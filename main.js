const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

// デバッグ時: 背面ウィンドウでも描画が止まらないようにする（capturePage用）
if (process.env.SHADERLIB_DEBUG) {
  app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
  app.commandLine.appendSwitch("disable-renderer-backgrounding");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#1a1a1e",
    title: "ShaderLib",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.removeMenu();

  // SHADERLIB_DEBUG_CYCLE: 起動後に全シェーダーを順番に表示してキャプチャ（検証用）
  const loadOptions = process.env.SHADERLIB_DEBUG_CYCLE
    ? { query: { debugcycle: "1" } }
    : undefined;
  win.loadFile(path.join(__dirname, "src", "index.html"), loadOptions);

  if (process.env.SHADERLIB_DEBUG) {
    win.setAlwaysOnTop(true);
    win.webContents.on("console-message", (_e, level, message, line, sourceId) => {
      console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
      const cycle = /^\[cycle\] (\w+)$/.exec(message);
      if (cycle && cycle[1] !== "done") {
        setTimeout(async () => {
          const image = await win.webContents.capturePage();
          const capturePath = path.join(app.getPath("temp"), `shaderlib-debug-${cycle[1]}.png`);
          fs.writeFileSync(capturePath, image.toPNG());
          console.log(`[debug] cycle capture saved: ${capturePath}`);
        }, 700);
      }
    });
    win.webContents.once("did-finish-load", () => {
      setTimeout(async () => {
        const image = await win.webContents.capturePage();
        const capturePath = path.join(app.getPath("temp"), "shaderlib-debug-capture.png");
        fs.writeFileSync(capturePath, image.toPNG());
        console.log(`[debug] capture saved: ${capturePath}`);
      }, 2500);
    });
  }
}

// Unityシェーダーの保存ダイアログ（単一ファイル）
ipcMain.handle("save-shader", async (_event, { fileName, content }) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: "Unityシェーダーを保存",
    defaultPath: fileName,
    filters: [{ name: "Unity Shader", extensions: ["shader"] }],
  });
  if (canceled || !filePath) return { saved: false };
  fs.writeFileSync(filePath, content, "utf8");
  return { saved: true, filePath };
});

// 複数ファイル構成のシェーダー: フォルダを選んでまとめて保存
ipcMain.handle("save-shader-multi", async (_event, { files }) => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: "保存先フォルダを選択",
    properties: ["openDirectory"],
  });
  if (canceled || !filePaths[0]) return { saved: false };
  for (const f of files) {
    fs.writeFileSync(path.join(filePaths[0], f.fileName), f.source, "utf8");
  }
  return { saved: true, filePath: filePaths[0] };
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  app.quit();
});
