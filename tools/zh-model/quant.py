import onnx, sys, os
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
from onnxconverter_common import float16
D = '/home/claude/phon/onnx_py'
m = onnx.load(f'{D}/model.onnx')
q = MatMulNBitsQuantizer(m, block_size=32, is_symmetric=True, accuracy_level=4)
q.process()
onnx.save(q.model.model, f'{D}/model_q4.onnx')
print('q4', os.path.getsize(f'{D}/model_q4.onnx') / 1e6)
m16 = float16.convert_float_to_float16(onnx.load(f'{D}/model_q4.onnx'), keep_io_types=True, op_block_list=['MatMulNBits'])
onnx.save(m16, f'{D}/model_q4f16.onnx')
print('q4f16', os.path.getsize(f'{D}/model_q4f16.onnx') / 1e6)
