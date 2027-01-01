"""The TinyASR Mandarin encoder with a CTC head, behind the interface of Kowairo's Mandarin model:
the app's normalised, padded 16 kHz audio in, `logits` out at one frame per 20 ms."""
import numpy as np
import torch, torch.nn.functional as F
from torch import nn
from torch.nn.utils import parametrize
import zipformer as Z
MODEL = 'https://raw.githubusercontent.com/dkaraush/tinyasr/82df8aaa266baacd80f54f80459028dd24e55b31/models/zh.tzf.gz'
DIMS = [192, 256, 384, 512, 384, 256]                      # the six stacks; mel: two 10 ms frames
CUT = {**{f's{i}': (sum(DIMS[:i]), sum(DIMS[:i + 1])) for i in range(6)}, 'mel': (1984, 2144), 'all': (0, 1984), 'all+mel': (0, 2144)}


class Front(nn.Module):
    """zipformer.Fbank as one convolution on the app's normalised audio (padded by `pad`). Its output is
    shifted by two frames so that the encoder's 20 ms frames sit where wav2vec2's do."""
    def __init__(self, level=0.06):
        super().__init__()
        fb = Z.Fbank(); n = 400
        pre = np.eye(n) - 0.97 * np.eye(n, k=-1); pre[0, 0] = 0.03
        a = np.arange(257)[:, None] * np.arange(n)[None] * 2 * np.pi / 512
        k = np.concatenate([np.cos(a), -np.sin(a)]) @ np.diag(fb.win.double().numpy()) @ pre @ (np.eye(n) - 1 / n) * level
        self.register_buffer('k', torch.tensor(k[:, None], dtype=torch.float32)); self.register_buffer('fb', fb.fb.T[:, :, None].contiguous())  # a conv, not a MatMul: 4-bit rounding skips it

    def forward(self, x):                                  # (B, n + 1440)
        with torch.autocast(x.device.type, enabled=False):  # speech power passes float16's maximum
            r, i = F.conv1d(x.float()[:, None], self.k, stride=160).chunk(2, 1)
            return F.conv1d(r * r + i * i, self.fb).transpose(1, 2).clamp_min(1.1920929e-07).log()


def frames(n): return (n - 400) // 320 + 1                 # wav2vec2's, for n padded samples


class Features(nn.Module):
    """Normalised, padded audio -> the six stacks and the log-mel, 50 frames per second."""
    def __init__(self, enc): super().__init__(); self.front, self.enc = Front(), enc

    def forward(self, x, lens=None):
        m = self.front(x)
        s = self.enc(m, None if lens is None else (lens + 1040) // 160 + 1, tap=True)['stacks'][1:]
        t = s[0].shape[1]                                  # an encoder frame is centred on mel frame 2i + 3
        return torch.cat(s + [m[:, 2:2 + 2 * t:2], m[:, 3:3 + 2 * t:2]], -1)


class Head(nn.Module):
    def __init__(self, kind, feats, mean, std, n):
        super().__init__()
        self.a, self.b = CUT[feats]; d = self.b - self.a
        self.register_buffer('mean', mean[self.a:self.b].clone()); self.register_buffer('std', std[self.a:self.b].clone())
        w = 256; self.kind = kind
        if kind == 'linear': self.out = nn.Linear(d, n); return
        self.inp, self.out, self.drop = nn.Linear(d, w), nn.Linear(w, n), nn.Dropout(0.15)
        self.blocks = nn.ModuleList(nn.ModuleDict(dict(n=nn.LayerNorm(w), i=nn.Linear(w, 2 * w), c=nn.Conv1d(w, w, 15, padding=7, groups=w),
                                                       o=nn.Linear(w, w), m=nn.LayerNorm(w), f=nn.Linear(w, 2 * w), g=nn.Linear(2 * w, w))) for _ in range(3))

    def forward(self, x, keep=None):                       # all features in, its own slice used
        x = (x[..., self.a:self.b] - self.mean) / self.std
        if self.kind == 'linear': return self.out(x)
        x = self.inp(self.drop(x))
        for b in self.blocks:
            h = F.glu(b['i'](b['n'](x)), -1)
            if keep is not None: h = h * keep
            x = x + self.drop(b['o'](F.silu(b['c'](h.transpose(1, 2)).transpose(1, 2))))
            x = x + self.drop(b['g'](F.silu(b['f'](b['m'](x)))))
        return self.out(x)


class Full(nn.Module):
    def __init__(self, net, head): super().__init__(); self.net, self.head = net, head

    def forward(self, input_values, lens=None):            # lens: samples of each clip in a padded batch
        n = frames(input_values.shape[1]); x = F.pad(input_values[:, None], (440, 1000), mode='replicate')[:, 0]
        if lens is None: return self.head(self.net(x)[:, :n])
        keep = (torch.arange(n, device=x.device)[None] < frames(lens)[:, None])[..., None].float()
        return self.head(self.net(x, lens)[:, :n], keep)


class FourBit(nn.Module):
    """A Linear weight as onnxruntime rounds it to 4 bits (symmetric, blocks of 32 inputs); gradients pass
    unchanged. Rounding twice gives the same weights, so the exported model is the one that was trained."""
    def forward(self, w):
        with torch.no_grad():
            x = F.pad(w.float(), (0, -w.shape[1] % 32)).unflatten(-1, (-1, 32))
            scale = x.gather(-1, x.abs().argmax(-1, keepdim=True)) / -8
            scale = torch.where(scale == 0, torch.ones_like(scale), scale)
            q = ((x / scale).round().clamp(-8, 7) * scale).flatten(-2)[:, :w.shape[1]]
        return w + (q - w).detach()


def four_bit(m, on=True):
    for l in m.modules():
        if on and type(l) is nn.Linear: parametrize.register_parametrization(l, 'weight', FourBit())
        if not on and parametrize.is_parametrized(l, 'weight'): parametrize.remove_parametrizations(l, 'weight')  # keeps the rounded weight
    return m
