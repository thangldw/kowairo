import sys, torch
from transformers import Wav2Vec2ForCTC
m = Wav2Vec2ForCTC.from_pretrained('/home/claude/phon/dlpy_hf').eval()
class W(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, input_values): return s.m(input_values).logits
x = torch.randn(1, 32000)
torch.onnx.export(W(m), (x,), '/home/claude/phon/onnx_py/model.onnx', input_names=['input_values'], output_names=['logits'],
                  dynamic_axes={'input_values': {0: 'batch', 1: 'samples'}, 'logits': {0: 'batch', 1: 'frames'}}, opset_version=17, dynamo=False)
print('exported')
