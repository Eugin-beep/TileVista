import * as ort from "./ort.wasm.min.mjs";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL(".", import.meta.url).href;
let session;
self.onmessage = async ({ data: { rgba, job } }) => {
  try {
    session ??= ort.InferenceSession.create(
      new URL("tiles.onnx", import.meta.url).href,
    );
    const model = await session;
    const area = 512 * 512;
    const input = new Float32Array(area * 3);
    for (let c = 0; c < 3; c++) {
      const mean = [0.485, 0.456, 0.406][c],
        std = [0.229, 0.224, 0.225][c];
      for (let i = 0; i < area; i++)
        input[c * area + i] = (rgba[i * 4 + c] / 255 - mean) / std;
    }
    const outputs = await model.run({
      pixel_values: new ort.Tensor("float32", input, [1, 3, 512, 512]),
    });
    const { dims, data } = outputs[model.outputNames[0]];
    const [, classes, height, width] = dims;
    const size = width * height,
      labels = new Uint8Array(size),
      counts = new Uint32Array(classes);
    for (let i = 0; i < size; i++) {
      let best = 0;
      for (let k = 1; k < classes; k++)
        if (data[k * size + i] > data[best * size + i]) best = k;
      labels[i] = best;
      counts[best]++;
    }
    self.postMessage({ job, width, height, labels, counts });
  } catch (error) {
    self.postMessage({ job, error: String(error) });
  }
};
