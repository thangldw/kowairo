"""PyTorch port of tinyasr's full-context Zipformer2 encoder (src/model.rs and src/fbank.rs at 82df8aa,
Apache-2.0). Parameter names are those of the weight file. On speech its 25 Hz output is within 1 to 4 %
(relative norm) of the engine's, which also rounds activations to 8 bits."""
import math
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn


class Fbank(nn.Module):
    """Kaldi log-mel: 25 ms povey window, 10 ms hop, 80 bins 20..7600 Hz, snip_edges false, no dither."""
    def __init__(self):
        super().__init__()
        n = np.arange(400)
        win = (0.5 - 0.5 * np.cos(2 * np.pi * n / 399)) ** 0.85
        mel = lambda f: 1127.0 * np.log(1 + f / 700.0)
        lo, hi = mel(20.0), mel(7600.0)
        d = (hi - lo) / 81
        m = mel(np.arange(256) * 16000.0 / 512)
        fb = np.zeros((257, 80))
        for b in range(80):
            l, c, r = lo + b * d, lo + (b + 1) * d, lo + (b + 2) * d
            fb[:256, b] = np.where((m > l) & (m <= c), (m - l) / d, np.where((m > c) & (m < r), (r - m) / d, 0))
        self.register_buffer('win', torch.tensor(win, dtype=torch.float32), False)
        self.register_buffer('fb', torch.tensor(fb, dtype=torch.float32), False)

    def forward(self, x):                                  # one clip, (n,)
        t = (len(x) + 80) // 160
        end = (t - 1) * 160 + 280
        r = max(0, end - len(x))
        x = torch.cat([x[:120].flip(0), x, x[len(x) - r:].flip(0) if r else x[:0]])
        w = x.unfold(0, 400, 160)[:t]
        w = w - w.mean(1, keepdim=True)
        w = torch.cat([w[:, :1] * 0.03, w[:, 1:] - 0.97 * w[:, :-1]], 1) * self.win
        p = torch.fft.rfft(w, 512).abs() ** 2
        return (p @ self.fb).clamp_min(torch.finfo(torch.float32).eps).log()


def swoosh_l(x): return F.softplus(x - 4) - 0.08 * x - 0.035
def swoosh_r(x): return F.softplus(x - 1) - 0.08 * x - 0.3132617


class BiasNorm(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.bias, self.log_scale = nn.Parameter(torch.zeros(d)), nn.Parameter(torch.zeros(()))

    def forward(self, x):
        return x * self.log_scale.exp() / (x - self.bias).pow(2).mean(-1, keepdim=True).sqrt()


class Bypass(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.bypass_scale = nn.Parameter(torch.zeros(d))

    def forward(self, orig, x): return orig + (x - orig) * self.bypass_scale


class FeedForward(nn.Module):
    def __init__(self, d, h):
        super().__init__()
        self.in_proj, self.out_proj = nn.Linear(d, h), nn.Linear(h, d)

    def forward(self, x): return self.out_proj(swoosh_l(self.in_proj(x)))


class AttnWeights(nn.Module):
    def __init__(self, d, h, qd, pd, pos):
        super().__init__()
        self.h, self.qd, self.pd = h, qd, pd
        self.in_proj, self.linear_pos = nn.Linear(d, h * (2 * qd + pd)), nn.Linear(pos, h * pd, bias=False)

    def forward(self, x, pe, mask):
        b, t, _ = x.shape
        q, k, p = self.in_proj(x).split([self.h * self.qd, self.h * self.qd, self.h * self.pd], -1)
        q, k, p = (v.view(b, t, self.h, -1).transpose(1, 2) for v in (q, k, p))
        s = q @ k.transpose(-1, -2)
        r = self.linear_pos(pe).view(2 * t - 1, self.h, self.pd).permute(1, 2, 0)    # h, pd, 2t-1
        a = p @ r                                                                     # b, h, t, 2t-1
        idx = torch.arange(t, device=x.device)
        a = a.gather(-1, (t - 1 - idx[:, None] + idx[None]).expand(b, self.h, t, t))
        s = s + a
        if mask is not None:
            s = s.masked_fill(mask[:, None, None], -1000.0)
        return s.softmax(-1)


class SelfAttn(nn.Module):
    def __init__(self, d, h, vd):
        super().__init__()
        self.h, self.in_proj, self.out_proj = h, nn.Linear(d, h * vd), nn.Linear(h * vd, d)

    def forward(self, x, w):
        b, t, _ = x.shape
        v = self.in_proj(x).view(b, t, self.h, -1).transpose(1, 2)
        return self.out_proj((w @ v).transpose(1, 2).reshape(b, t, -1))


class NonlinAttn(nn.Module):
    def __init__(self, d):
        super().__init__()
        h = 3 * d // 4
        self.in_proj, self.out_proj = nn.Linear(d, 3 * h), nn.Linear(h, d)

    def forward(self, x, w):
        s, v, y = self.in_proj(x).chunk(3, -1)
        return self.out_proj((w[:, 0] @ (v * s.tanh())) * y)


class ChunkConv(nn.Module):
    def __init__(self, d, k):
        super().__init__()
        self.k = k
        self.causal_conv = nn.Conv1d(d, d, k // 2 + 1, groups=d)
        self.chunkwise_conv = nn.Conv1d(d, d, k, padding=k // 2, groups=d)
        self.chunkwise_conv_scale = nn.Parameter(torch.zeros(2, d, k))

    def forward(self, x, lens=None):                       # b, d, t
        k, t = self.k, x.shape[-1]
        a = self.causal_conv(F.pad(x, (k // 2, 0)))
        b = self.chunkwise_conv(x)
        l, r = self.chunkwise_conv_scale                   # the first and last k frames have their own scale
        left = F.pad(l, (0, t))[:, :t]
        if lens is None:
            return a + b * (1 + left + F.pad(r, (t, 0))[:, k:])
        # a padded batch: each clip's own end
        i = torch.arange(t, device=x.device)[None] - (lens[:, None] - k)
        right = r[:, i.clamp(0, k - 1)].transpose(0, 1) * ((i >= 0) & (i < k))[:, None]
        return a + b * (1 + left + right)


class Conv(nn.Module):
    def __init__(self, d, k):
        super().__init__()
        self.in_proj, self.depthwise_conv, self.out_proj = nn.Linear(d, 2 * d), ChunkConv(d, k), nn.Linear(d, d)

    def forward(self, x, mask, lens):
        v, g = self.in_proj(x).chunk(2, -1)
        v = v * g.sigmoid()
        if mask is not None:
            v = v.masked_fill(mask[..., None], 0)
        return self.out_proj(swoosh_r(self.depthwise_conv(v.transpose(1, 2), lens)).transpose(1, 2))


class Layer(nn.Module):
    def __init__(self, d, h, qd, vd, pd, pos, k, ff):
        super().__init__()
        self.self_attn_weights = AttnWeights(d, h, qd, pd, pos)
        self.feed_forward1, self.feed_forward2, self.feed_forward3 = (FeedForward(d, f) for f in ff)
        self.nonlin_attention = NonlinAttn(d)
        self.self_attn1, self.self_attn2 = SelfAttn(d, h, vd), SelfAttn(d, h, vd)
        self.conv_module1, self.conv_module2 = Conv(d, k), Conv(d, k)
        self.norm, self.bypass, self.bypass_mid = BiasNorm(d), Bypass(d), Bypass(d)

    def forward(self, x, pe, mask, lens):
        o = x
        w = self.self_attn_weights(x, pe, mask)
        x = x + self.feed_forward1(x)
        x = x + self.nonlin_attention(x, w)
        x = x + self.self_attn1(x, w)
        x = x + self.conv_module1(x, mask, lens)
        x = x + self.feed_forward2(x)
        x = self.bypass_mid(o, x)
        x = x + self.self_attn2(x, w)
        x = x + self.conv_module2(x, mask, lens)
        x = x + self.feed_forward3(x)
        return self.bypass(o, self.norm(x))


class Downsample(nn.Module):
    def __init__(self, ds):
        super().__init__()
        self.ds, self.bias = ds, nn.Parameter(torch.zeros(ds))

    def forward(self, x):
        b, t, d = x.shape
        x = torch.cat([x, x[:, -1:].expand(b, self.ds - 1, d)], 1)[:, :(t + self.ds - 1) // self.ds * self.ds]
        return (x.view(b, -1, self.ds, d) * self.bias.softmax(0)[:, None]).sum(2)


def rel_pos(t, dim, device):
    v = torch.arange(-(t - 1), t, device=device, dtype=torch.float32)
    cl = math.sqrt(dim)
    c = cl * v.sign() * ((v.abs() + cl).log() - math.log(cl))
    a = (c / (dim / (2 * math.pi))).atan()[:, None] * torch.arange(1, dim // 2 + 1, device=device)
    pe = torch.stack([a.cos(), a.sin()], -1).flatten(1)
    return torch.cat([pe[:, :-1], torch.ones_like(pe[:, :1])], 1)


class Stack(nn.Module):
    def __init__(self, n, ds, d, pos, args):
        super().__init__()
        self.ds, self.d, self.pos = ds, d, pos
        self.layers = nn.ModuleList(Layer(d, pos=pos, **args(i)) for i in range(n))
        if ds > 1:
            self.downsample, self.out_combiner = Downsample(ds), Bypass(d)

    def forward(self, x, lens):
        o, t = x, x.shape[1]
        if self.ds > 1:
            if lens is not None:                           # the engine repeats a clip's own last frame
                i = torch.arange(t, device=x.device)[None].minimum(lens[:, None] - 1)
                x = x.gather(1, i[..., None].expand_as(x))
            x = self.downsample(x)
        mask = dl = None
        if lens is not None:
            dl = -(-lens // self.ds)
            mask = torch.arange(x.shape[1], device=x.device)[None] >= dl[:, None]
        pe = rel_pos(x.shape[1], self.pos, x.device)
        for l in self.layers:
            x = l(x, pe, mask, dl)
        if self.ds > 1:
            x = self.out_combiner(o, x.repeat_interleave(self.ds, 1)[:, :t])
        return x


class Embed(nn.Module):
    def __init__(self, c, d, hid):
        super().__init__()
        self.conv = nn.ModuleDict({'0': nn.Conv2d(1, c[0], 3, padding=(0, 1)), '4': nn.Conv2d(c[0], c[1], 3, stride=2),
                                   '7': nn.Conv2d(c[1], c[2], 3, stride=(1, 2))})
        self.convnext = nn.ModuleDict({'depthwise_conv': nn.Conv2d(c[2], c[2], 7, padding=3, groups=c[2]),
                                       'pointwise_conv1': nn.Conv2d(c[2], hid, 1), 'pointwise_conv2': nn.Conv2d(hid, c[2], 1)})
        self.out, self.out_norm = nn.Linear(c[2] * 19, d), BiasNorm(d)

    def forward(self, x, lens=None):                       # b, t, 80
        x = x[:, None]
        for c in self.conv.values():
            x = swoosh_r(c(x))
        if lens is not None:
            x = x.masked_fill((torch.arange(x.shape[2], device=x.device)[None] >= lens[:, None])[:, None, :, None], 0)
        n = self.convnext
        x = x + n['pointwise_conv2'](swoosh_l(n['pointwise_conv1'](n['depthwise_conv'](x))))
        return self.out_norm(self.out(x.transpose(1, 2).flatten(2)))


class Encoder(nn.Module):
    def __init__(self, cfg, t, lang=0):
        super().__init__()
        ns, g = cfg['n_stacks'], lambda k, s: cfg[f'{k}.{s}']
        w = lambda k: t[f'encoder_embed.{k}.weight'].shape
        self.encoder_embed = Embed([w('conv.0')[0], w('conv.4')[0], w('conv.7')[0]], g('encoder_dim', 0), w('convnext.pointwise_conv1')[0])
        ff = lambda s: lambda i: dict(h=g('num_heads', s), qd=g('query_head_dim', s), vd=g('value_head_dim', s), pd=g('pos_head_dim', s),
                                      k=g('cnn_module_kernel', s),
                                      ff=[t[f'encoder.encoders.{s}{"" if g("downsampling_factor", s) == 1 else ".encoder"}.layers.{i}.feed_forward{j}.in_proj.weight'].shape[0] for j in (1, 2, 3)])
        self.stacks = nn.ModuleList(Stack(g('num_encoder_layers', s), g('downsampling_factor', s), g('encoder_dim', s), cfg['pos_dim'], args=ff(s)) for s in range(ns))
        self.downsample_output = Downsample(2)
        self.lang = nn.Parameter(torch.zeros(g('encoder_dim', 0)))
        sd = {}
        for k in self.state_dict():
            if k == 'lang':
                v = t['lang_embed.weight'][lang]
            elif k.startswith('stacks.'):
                _, s, r = k.split('.', 2)
                if r.startswith('layers.') and g('downsampling_factor', s) > 1:
                    r = 'encoder.' + r
                v = t[f'encoder.encoders.{s}.{r}']
            else:
                v = t[k if k.startswith('encoder_embed') else 'encoder.' + k]
            sd[k] = torch.from_numpy(np.ascontiguousarray(v))
        self.load_state_dict(sd)

    def forward(self, feats, lens=None, tap=False):        # b, t, 80 at 100 Hz; lens in those frames
        if lens is not None:
            lens = (lens - 7) // 2
        x = self.encoder_embed(feats, lens) + self.lang
        outs = [x]
        for s in self.stacks:
            d = x.shape[-1]
            x = x[..., :s.d] if d >= s.d else F.pad(x, (0, s.d - d))
            x = s(x, lens)
            outs.append(x)
        full, od = [outs[-1]], outs[-1].shape[-1]
        for o in reversed(outs[1:-1]):
            if o.shape[-1] > od:
                full.append(o[..., od:])
                od = o.shape[-1]
        full = torch.cat(full, -1)                         # 50 Hz
        r = {'50hz': full, '25hz': self.downsample_output(full), 'lens': lens}
        if tap:
            r['stacks'] = outs
        return r
