// Watches the GPU for mistakes, which it only reports: a shader that doesn't
// compile leaves the graph black and throws nothing.
const problems: string[] = [];

const requestDevice = GPUAdapter.prototype.requestDevice;
GPUAdapter.prototype.requestDevice = async function (descriptor) {
  const device = await requestDevice.call(this, descriptor);
  device.addEventListener("uncapturederror", ({ error }) => {
    problems.push(error.message);
  });
  // Losing the device leaves the graph blank, unless it was let go of.
  let letGo = false;
  const destroy = device.destroy.bind(device);
  device.destroy = () => {
    letGo = true;
    destroy();
  };
  void device.lost.then(({ message }) => {
    if (!letGo) problems.push(`the device was lost: ${message}`);
  });
  const createShaderModule = device.createShaderModule.bind(device);
  device.createShaderModule = (given) => {
    const module = createShaderModule(given);
    void module.getCompilationInfo().then(({ messages }) => {
      for (const { type, lineNum, message } of messages) {
        problems.push(`shader ${type}, line ${lineNum}: ${message}`);
      }
    });
    return module;
  };
  return device;
};

/** What has gone wrong on the GPU since this was last asked. */
export const gpuProblems = () => problems.splice(0);
