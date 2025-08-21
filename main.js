const { app, BrowserWindow, session } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false, // 保持安全
      contextIsolation: true, // 保持隔离
      sandbox: false // 允许扩展加载
    }
  });

  // 定义多个扩展路径
  const extensionPaths = [
    path.join(__dirname, 'extensions/Showdex'),
    path.join(__dirname, 'extensions/PS_CN'),
//有Bug    path.join(__dirname, 'extensions/Battle_History'),
    path.join(__dirname, 'extensions/Extra_Buttons'),
    path.join(__dirname, 'extensions/Hide_Replay'),
    path.join(__dirname, 'extensions/Team_Backup'),
    path.join(__dirname, 'extensions/ELO_Fetcher'),
    path.join(__dirname, 'extensions/ZAL')
  ];

  // 加载所有扩展
  extensionPaths.forEach(extensionPath => {
    console.log('尝试加载扩展路径：', extensionPath);
    session.defaultSession.loadExtension(extensionPath, { allowFileAccess: true })
      .then((ext) => console.log('扩展加载成功：', ext.name, ext.id))
      .catch(err => console.error('扩展加载失败：', extensionPath, err.message));
  });

  // 加载 Pokemon Showdown 网页
  win.loadURL('https://play.pokemonshowdown.com/');
  win.webContents.openDevTools(); // 打开 DevTools 以便调试
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});