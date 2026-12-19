// 飞行使用公里级空域，避免同时初始化步行世界的地形、后处理与输入监听器。
const flying = new URLSearchParams(location.search).has('flight');
const boot = flying ? import('./flight/main.js') : import('./main.js');
boot.catch(error => {
  console.error(error);
  const loading = document.getElementById('loading');
  const back = document.createElement('a');
  back.href = './';
  back.style.color = '#fff';
  back.textContent = '场景载入失败 · 返回五岛首页';
  loading?.replaceChildren(back);
});
