const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shaderlib", {
  saveShader: (fileName, content) =>
    ipcRenderer.invoke("save-shader", { fileName, content }),
  saveShaderMulti: (files) =>
    ipcRenderer.invoke("save-shader-multi", { files }),
});
