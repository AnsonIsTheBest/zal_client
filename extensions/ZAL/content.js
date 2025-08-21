(function() {
  'use strict';

  // 获取插件内本地图片路径
  const localImage = chrome.runtime.getURL("images/mypic.png");

  function replaceBackground() {
    const body = document.querySelector("body");
    if (body) {
      // 保持原来的样式，只替换背景图
      body.style.backgroundImage = `url("${localImage}")`;
      body.style.backgroundRepeat = "no-repeat";
      body.style.backgroundAttachment = "fixed";
      body.style.backgroundSize = "cover";
      body.style.backgroundPosition = "left center";
      console.log("背景已替换为插件本地图片");
    }
  }

  // 页面加载时执行
  window.addEventListener("load", function() {
    setTimeout(replaceBackground, 2000); // 延迟以确保原背景已设置
  });

  // 监听 DOM 变化，防止原背景覆盖回来
  const observer = new MutationObserver(replaceBackground);
  observer.observe(document.body, { attributes: true, attributeFilter: ["style"] });
})();
