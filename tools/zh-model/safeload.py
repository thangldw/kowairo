# Loads the checkpoint with PyTorch's restricted unpickler. The file references one non-tensor
# class (a fairseq vocabulary object); a inert stand-in is allow-listed so no foreign code runs.
import sys, types, torch
class Dictionary:
    def __setstate__(self, state): self.__dict__.update(state if isinstance(state, dict) else {})
Dictionary.__module__ = 'fairseq.data.dictionary'
for name in ('fairseq', 'fairseq.data', 'fairseq.data.dictionary'): sys.modules.setdefault(name, types.ModuleType(name))
sys.modules['fairseq.data.dictionary'].Dictionary = Dictionary
def load(path):
    with torch.serialization.safe_globals([Dictionary]):
        return torch.load(path, map_location='cpu', weights_only=True)
