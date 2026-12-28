/* Orbit / Spira DApp — 纯前端，直接读写合约。没有后端，没有私钥。同一套代码，config.js 里 promo 决定有没有推广。 */
(function () {
'use strict';
const { ethers } = window;
const CFG = window.APP_CONFIG;
const NET = CFG.networks[CFG.active];
const A = NET.a;
const CHAIN_ID = parseInt(NET.chainIdHex, 16);
const PROMO = !!CFG.promo;          // Orbit = true（有直推和活跃奖金），Spira = false
const BRAND = CFG.brand || 'Orbit';
const PFX = (CFG.id || 'orbit') + '_';
const ZERO = ethers.ZeroAddress;
const MAX = ethers.MaxUint256;
const E18 = 10n ** 18n;
const TAXB = 10n; // 币的买卖税 10%

// ------------------------------------------------------------------ ABI
const ERC20 = ['function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function totalSupply() view returns (uint256)'];
const ABI = {
  entry: [
    'function register(address sponsor)',
    'function buyUsdt(address sponsor,uint256 amount,uint256 minLock,uint256 deadline)',
    'function buyBnb(address sponsor,uint256 minLock,uint256 deadline) payable',
    'function reinvestBuy(uint256 amount,uint256 minLock,uint256 deadline)',
    'function reinvest(address) view returns (uint256)',
  ],
  ledger: [
    'function isMember(address) view returns (bool)', 'function sponsorOf(address) view returns (address)',
    'function members(address) view returns (address sponsor,bool registered,bool hasBought,bool exited,uint32 round,uint32 activeOrders,uint256 invested,uint256 income)',
    'event Registered(address indexed user,address indexed sponsor)',
  ],
  factory: ['function ordersOf(address) view returns (address[])', 'function sellMany(address[] orders,uint256[] amounts,uint256[] minWbnbs,bool toUsdt,uint256 deadline)'],
  order: [
    'function daysDone() view returns (uint32)', 'function startDay() view returns (uint32)', 'function perDay() view returns (uint256)',
    'function tracked() view returns (uint256)', 'function closed() view returns (bool)', 'function settled() view returns (bool)', 'function round() view returns (uint32)',
    'function buyToday()', 'function sell(uint256 amount,bool toUsdt,uint256 minWbnb,uint256 deadline)',
  ],
  dist: [
    'function pendingOf(uint8,address) view returns (uint256)', 'function weight(uint8,address) view returns (uint256)',
    'function nodes(address) view returns (uint256)', 'function nodeEarnedUsdt(address) view returns (uint256)',
    'function claimLP()', 'function claimHold()', 'function claimNode()', 'function claimAll()',
  ],
  bonus: [
    'function currentMonth() view returns (uint256)', 'function nextToSettle() view returns (uint256)',
    'function refs(uint256,address) view returns (uint256)', 'function pending(uint256,address) view returns (uint256 shares,uint256 amount)',
    'function claim(uint256 month)', 'function claimMany(uint256[] months)',
  ],
  nodes: ['function buy(uint256 count)'],
  lock: [
    'function count(address) view returns (uint256)', 'function itemOf(address,uint256) view returns (uint256 amount,uint64 unlockAt,bool sold)',
    'function sell(uint256 id,bool toUsdt,uint256 minWbnb,uint256 deadline)',
  ],
  lpm: ['function units(address) view returns (uint256)', 'function recU(address) view returns (uint256)', 'function add(uint256 usdtAmount,uint256 minUnits,uint256 deadline) payable', 'function remove(uint256 u,uint256 minBnbOut,uint256 deadline)'],
  guard: ['function bnbPrice() view returns (uint256)', 'function lpValueUsdt(uint256) view returns (uint256)', 'function tokenValueUsdt(uint256) view returns (uint256)'],
  pair: ['function getReserves() view returns (uint112,uint112,uint32)', 'function token0() view returns (address)', 'function totalSupply() view returns (uint256)'],
  router: ['function getAmountsOut(uint256,address[]) view returns (uint256[])'],
};

// ------------------------------------------------------------------ 状态
const S = {
  lang: 'zh', page: 'home', account: null, signer: null, bp: null,
  d: {}, ready: false, loading: false,
  sellOpen: false, hOpen: {}, sellUsdt: true, sellPct: 100, histOpen: false,
  mode: 'auto', slip: 30,
  lpTab: 'add', lpUseUsdt: false, lpPct: 100, lpRemU: '',
  payUsdt: true, buyAmt: '', lpAmt: '', nodeQty: 1, reAmt: '',
  team: null, bonusModal: null,
  toasts: [],
};
try { S.mode = localStorage.getItem(PFX + 'mode') || 'auto'; } catch (e) {}
const HK = () => PFX + 'hist_' + CHAIN_ID + '_' + (S.account || '');
function histAdd(label, hash) { try { const h = JSON.parse(localStorage.getItem(HK()) || '[]'); h.unshift({ t: Date.now(), l: label, h: hash }); localStorage.setItem(HK(), JSON.stringify(h.slice(0, 100))); } catch (e) {} }

const $ = (s, r) => (r || document).querySelector(s);
const fmtU = (x) => Math.floor(x * 100) / 100;
const configured = !!(A.token && A.entry && A.ledger && A.guard && A.dist && A.factory && A.lpm && A.nodes && A.pair && A.lock && A.usdt && A.wbnb && A.router && (!PROMO || A.bonus));

// ------------------------------------------------------------------ 语言
function detectLang() {
  let l = null;
  try { l = localStorage.getItem(PFX + 'lang'); } catch (e) {}
  if (l && I18N[l]) return l;
  const n = (navigator.language || 'en').toLowerCase();
  if (n.startsWith('zh')) return /tw|hk|hant/.test(n) ? 'tw' : 'zh';
  const m = { en: 'en', ms: 'ms', hi: 'hi', vi: 'vi', th: 'th', ja: 'ja', ko: 'ko', id: 'id' };
  return m[n.slice(0, 2)] || 'en';
}
// ---- 快要出局提醒的文字（10 种语言）
try { const XW = {"zh": {"exit_warn": "⚠️ 你的收入快到 2 倍上限了，只剩 {x} U。满了就会出局，订单里的币会被销毁。现在复投或加投入，可以避免出局。", "exit_btn": "去复投"}, "en": {"exit_warn": "⚠️ You are close to the 2x income cap, only {x} U left. When it is full you exit and the tokens in your orders are burned. Reinvest or add more now to avoid exit.", "exit_btn": "Reinvest"}, "th": {"exit_warn": "⚠️ รายได้ของคุณใกล้ถึงเพดาน 2 เท่าแล้ว เหลืออีกเพียง {x} U เมื่อเต็มคุณจะออกจากรอบ และโทเคนในออเดอร์จะถูกเผา ลงทุนซ้ำหรือเพิ่มเงินลงทุนตอนนี้เพื่อหลีกเลี่ยงการออก", "exit_btn": "ลงทุนซ้ำ"}, "ja": {"exit_warn": "⚠️ 収入が上限の2倍に近づいています。残りは {x} U だけです。上限に達すると終了となり、注文内のトークンは焼却されます。今すぐ再投資または追加投資をすれば終了を避けられます。", "exit_btn": "再投資へ"}, "ko": {"exit_warn": "⚠️ 수입이 2배 한도에 거의 도달했습니다. 남은 금액은 {x} U 입니다. 가득 차면 종료되며 주문 안의 토큰은 소각됩니다. 지금 재투자하거나 추가 투자하면 종료를 피할 수 있습니다.", "exit_btn": "재투자하기"}, "hi": {"exit_warn": "⚠️ आपकी आय 2 गुना सीमा के करीब है, सिर्फ़ {x} U बाकी है। भर जाने पर आप बाहर हो जाएँगे और ऑर्डर के टोकन जला दिए जाएँगे। बाहर होने से बचने के लिए अभी री-इन्वेस्ट करें या और निवेश जोड़ें।", "exit_btn": "री-इन्वेस्ट करें"}, "tw": {"exit_warn": "⚠️ 你的收入快到 2 倍上限了，只剩 {x} U。滿了就會出局，訂單裡的幣會被銷毀。現在複投或加投入，可以避免出局。", "exit_btn": "去複投"}, "ms": {"exit_warn": "⚠️ Pendapatan anda hampir mencapai had 2 kali ganda, tinggal {x} U sahaja. Apabila penuh anda keluar dan token dalam pesanan akan dibakar. Labur semula atau tambah pelaburan sekarang untuk mengelak keluar.", "exit_btn": "Labur semula"}, "id": {"exit_warn": "⚠️ Pendapatan Anda hampir mencapai batas 2x, tinggal {x} U. Jika penuh, Anda keluar dan token di dalam order akan dibakar. Reinvest atau tambah investasi sekarang untuk menghindari keluar.", "exit_btn": "Reinvest"}, "vi": {"exit_warn": "⚠️ Thu nhập của bạn sắp chạm giới hạn gấp 2, chỉ còn {x} U. Khi đầy bạn sẽ bị loại và token trong lệnh sẽ bị đốt. Hãy tái đầu tư hoặc đầu tư thêm ngay để tránh bị loại.", "exit_btn": "Tái đầu tư"}}; Object.keys(XW).forEach((l) => { if (I18N[l]) Object.assign(I18N[l], XW[l]); }); } catch (e) {}
function t(k, p) {
  let s = (I18N[S.lang] && I18N[S.lang][k]) || (S.lang === 'tw' && I18N.zh[k]) || I18N.en[k] || k;
  if (p) for (const x in p) s = s.split('{' + x + '}').join(p[x]);
  return s.split('EVER').join(BRAND);
}
const LOCALES = { zh: 'zh-CN', en: 'en-US', ms: 'ms-MY', hi: 'hi-IN', vi: 'vi-VN', th: 'th-TH', ja: 'ja-JP', ko: 'ko-KR', id: 'id-ID', tw: 'zh-TW' };

// ------------------------------------------------------------------ 工具
function num(wei, dp) {
  wei = BigInt(wei || 0n);
  let d = dp == null ? 3 : dp;
  if (d > 3) d = wei > 0n && wei < 10n ** 16n ? d : 3;
  const sc = 10n ** BigInt(18 - d), f = (wei / sc) * sc;
  const v = Number(ethers.formatUnits(f, 18));
  return v.toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: d });
}
const flN = (x, d = 3) => { const k = 10 ** d; return Math.floor(x * k + 1e-9) / k; };
function nn(v) {
  let x = String(v == null ? '' : v).trim().replace(/\s/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/。/g, '.').replace(/，/g, ',');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(x)) x = x.replace(/,/g, '');
  else x = x.replace(/,/g, '.');
  const i = x.indexOf('.'); if (i >= 0) x = x.slice(0, i + 1) + x.slice(i + 1).replace(/\./g, '');
  const j = x.indexOf('.'); if (j >= 0) x = x.slice(0, j + 4);
  return x;
}
function numS(v, dp) { return v > 0n && v < 10n ** 16n ? num(v, 8) : num(v, dp == null ? 3 : dp); }
const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function safe(p, def) { try { return await p; } catch (e) { return def; } }
function errMsg(e) {
  if (!e) return '';
  if (e.code === 'ACTION_REJECTED' || e.code === 4001) return 'rejected';
  let raw = ''; try { raw = JSON.stringify(e, (k, v) => (typeof v === 'bigint' ? v.toString() : v)); } catch (x) {} raw += String(e.message || '');
  const hx = raw.match(/0x08c379a0[0-9a-fA-F]+/);
  if (hx) { try { return ethers.AbiCoder.defaultAbiCoder().decode(['string'], '0x' + hx[0].slice(10))[0].slice(0, 140); } catch (x) {} }
  let m = e.reason || (e.error && e.error.message) || (e.info && e.info.error && e.info.error.message) || e.shortMessage || e.message || String(e);
  if (e.shortMessage === 'could not coalesce error' && !(e.error && e.error.message)) { const mm = raw.match(/"message":"([^"]{3,120})"/); if (mm) m = mm[1]; }
  m = String(m).replace(/^execution reverted:?\s*/i, '').replace(/\(action=.*$/s, '');
  m = m.replace(/:?\s*0x[0-9a-fA-F]{20,}/g, '').trim();
  return m.slice(0, 140);
}
let TOFF = 0;
async function syncTime() { const b = await safe(rp.getBlock('latest'), null); if (b) TOFF = b.timestamp - Math.floor(Date.now() / 1000); }
function dl() { return Math.floor(Date.now() / 1000) + TOFF + 20 * 60; }
function toast(msg, kind, ms) {
  const id = Math.random();
  S.toasts.push({ id, msg, kind: kind || 'info' });
  drawToasts();
  if (ms !== 0) setTimeout(() => { S.toasts = S.toasts.filter((x) => x.id !== id); drawToasts(); }, ms || 4500);
  return id;
}
function clearToast(id) { S.toasts = S.toasts.filter((x) => x.id !== id); drawToasts(); }
function drawToasts() {
  const el = $('#toasts');
  if (el) el.innerHTML = S.toasts.map((x) => `<div class="toast ${x.kind}">${esc(x.msg)}</div>`).join('');
}
const pcOut = (i, rI, rO) => { if (i <= 0n || rI <= 0n || rO <= 0n) return 0n; const f = i * 9975n; return (f * rO) / (rI * 10000n + f); };
const pctMul = (x, f) => (x * BigInt(Math.floor(f * 10000))) / 10000n;

// ------------------------------------------------------------------ 合约对象
let rp, R = {}, W = {};
function initContracts() {
  const urls = NET.rpcs && NET.rpcs.length ? NET.rpcs : [NET.rpc];
  const mkp = (u) => new ethers.JsonRpcProvider(u, CHAIN_ID, { staticNetwork: true, batchMaxCount: 10 });
  rp = urls.length > 1
    ? new ethers.FallbackProvider(urls.map((u, i) => ({ provider: mkp(u), priority: i + 1, weight: 1, stallTimeout: 2000 })), CHAIN_ID, { quorum: 1 })
    : mkp(urls[0]);
  const mk = (addr, abi, runner) => new ethers.Contract(addr, abi, runner);
  R = { usdt: mk(A.usdt, ERC20, rp), token: mk(A.token || ZERO, ERC20, rp), router: mk(A.router, ABI.router, rp) };
  if (configured) {
    R.entry = mk(A.entry, ABI.entry, rp); R.ledger = mk(A.ledger, ABI.ledger, rp); R.factory = mk(A.factory, ABI.factory, rp);
    R.dist = mk(A.dist, ABI.dist, rp); R.nodes = mk(A.nodes, ABI.nodes, rp); R.lock = mk(A.lock, ABI.lock, rp);
    R.lpm = mk(A.lpm, ABI.lpm, rp); R.guard = mk(A.guard, ABI.guard, rp); R.pair = mk(A.pair, ABI.pair, rp);
    if (PROMO) R.bonus = mk(A.bonus, ABI.bonus, rp);
  }
}
// 直接让钱包发交易（不经过 ethers 的包装，错误原样拿到）。没弹确认就失败的自动再试；点了"拒绝"的不再试。
async function sendRaw(to, data, gas, value) {
  const eth = window.ethereum, from = S.account;
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const tx = { from, to, data, gas: '0x' + gas.toString(16) };
      if (value && value > 0n) tx.value = '0x' + value.toString(16);
      return await eth.request({ method: 'eth_sendTransaction', params: [tx] });
    } catch (e) {
      last = e;
      if (e && (e.code === 4001 || e.code === 'ACTION_REJECTED' || /reject|denied|cancel/i.test(String(e.message || '')))) throw e;
      if (i < 3) await sleep(2500);
    }
  }
  throw last;
}
// 最后一个参数如果是 {value: wei}，就是随交易发 BNB
function splitOv(args) { const l = args[args.length - 1]; if (l && typeof l === 'object' && !Array.isArray(l) && 'value' in l) return [args.slice(0, -1), BigInt(l.value)]; return [args, 0n]; }
function wrapW(c) {
  const rc = new ethers.Contract(c.target, c.interface, rp), o = { target: c.target, interface: c.interface, getAddress: () => c.getAddress() };
  c.interface.forEachFunction((f) => {
    const n = f.name; if (o[n]) return;
    if (f.stateMutability === 'view' || f.stateMutability === 'pure') { o[n] = (...a) => c[n](...a); return; }
    const fn = async (...a0) => {
      const [args, value] = splitOv(a0);
      let gas, last;
      for (let i = 0; i < 3 && gas === undefined; i++) {
        try { gas = await rc[n].estimateGas(...args, { from: S.account, value }); } catch (e) { last = e; if (i < 2) await sleep(2500); }
      }
      if (gas === undefined) throw last;
      const data = c.interface.encodeFunctionData(n, args);
      const hash = await sendRaw(c.target, data, (gas * 13n) / 10n + 30000n, value);
      return {
        hash,
        wait: async () => {
          let rc2 = null;
          for (let i = 0; i < 60 && !rc2; i++) {
            try { rc2 = await rp.getTransactionReceipt(hash); } catch (e) {}
            if (!rc2) await sleep(2500);
          }
          if (!rc2) throw new Error('等不到确认，请稍后在"记录"里查看');
          if (rc2.status === 0) throw new Error('transaction failed');
          return rc2;
        },
      };
    };
    fn.staticCall = (...a) => rc[n].staticCall(...a, { from: S.account });
    o[n] = fn;
  });
  return o;
}
function initSigner() {
  const mk = (addr, abi) => new ethers.Contract(addr, abi, S.signer);
  W = {
    usdt: wrapW(mk(A.usdt, ERC20)), token: wrapW(mk(A.token, ERC20)),
    entry: wrapW(mk(A.entry, ABI.entry)), dist: wrapW(mk(A.dist, ABI.dist)), nodes: wrapW(mk(A.nodes, ABI.nodes)),
    lock: wrapW(mk(A.lock, ABI.lock)), lpm: wrapW(mk(A.lpm, ABI.lpm)),
  };
  if (PROMO) W.bonus = wrapW(mk(A.bonus, ABI.bonus));
}
const orderW = (addr) => wrapW(new ethers.Contract(addr, ABI.order, S.signer));
const orderR = (addr) => new ethers.Contract(addr, ABI.order, rp);

// ------------------------------------------------------------------ 钱包
async function ensureChain() {
  const eth = window.ethereum;
  const cur = await eth.request({ method: 'eth_chainId' });
  if (parseInt(cur, 16) === CHAIN_ID) return true;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: NET.chainIdHex }] });
  } catch (e) {
    if (e && (e.code === 4902 || /Unrecognized|not added|unknown chain/i.test(e.message || ''))) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: NET.chainIdHex, chainName: NET.name, nativeCurrency: NET.currency, rpcUrls: [NET.rpc], blockExplorerUrls: [NET.explorer] }],
      });
    } else throw e;
  }
  return true;
}
async function afterConnect(accs) {
  if (!accs || !accs.length) return;
  S.bp = new ethers.BrowserProvider(window.ethereum, 'any');
  S.signer = await S.bp.getSigner(accs[0]);
  S.account = ethers.getAddress(accs[0]);
  initSigner();
  try { localStorage.setItem(PFX + 'conn', '1'); } catch (e) {}
  await refresh();
}
async function connect() {
  if (!window.ethereum) { toast(t('need_wallet'), 'err', 8000); return; }
  try {
    S.connecting = true; render();
    const accs = await window.ethereum.request({ method: 'eth_requestAccounts' });
    await ensureChain();
    await afterConnect(accs);
  } catch (e) {
    const m = errMsg(e); if (m !== 'rejected') toast(t('tx_fail', { e: m }), 'err');
  } finally { S.connecting = false; render(); }
}
async function tryRestore() {
  if (!window.ethereum) return;
  let was = false; try { was = localStorage.getItem(PFX + 'conn') === '1'; } catch (e) {}
  if (!was) return;
  try {
    const accs = await window.ethereum.request({ method: 'eth_accounts' });
    const cur = await window.ethereum.request({ method: 'eth_chainId' });
    if (accs.length && parseInt(cur, 16) === CHAIN_ID) await afterConnect(accs);
  } catch (e) {}
}
function hookWallet() {
  if (!window.ethereum || !window.ethereum.on) return;
  window.ethereum.on('accountsChanged', (a) => { if (!a.length) { S.account = null; S.signer = null; S.d = {}; render(); } else afterConnect(a); });
  window.ethereum.on('chainChanged', () => { location.reload(); });
}

// ------------------------------------------------------------------ 交易辅助
async function runTx(fn, label) {
  let id = toast(t('tx_confirm'), 'info', 0);
  try {
    await ensureChain();
    await syncTime();
    const r = await fn();
    clearToast(id); id = toast(t('tx_pending'), 'info', 0);
    const rc = await r.wait();
    clearToast(id); toast(t('tx_ok'), 'ok');
    if (label) histAdd(label, r.hash);
    (S.histPend = S.histPend || []).push(rc.blockNumber);
    return true;
  } catch (e) {
    clearToast(id);
    const m = errMsg(e); if (m !== 'rejected') toast(/INSUFFICIENT_OUTPUT_AMOUNT/i.test(m) ? t('err_price_moved') : t('tx_fail', { e: m }) + ' [' + VERSION + ']', 'err', 9000);
    return false;
  }
}
async function ensureAllowance(token, spender, need) {
  const cur = await token.allowance(S.account, spender);
  if (cur >= need) return true;
  const id = toast(t('approving'), 'info', 0);
  try {
    const c = wrapW(new ethers.Contract(await token.getAddress(), ERC20, S.signer));
    const r = await c.approve(spender, MAX); await r.wait(); clearToast(id); return true;
  } catch (e) {
    clearToast(id); const m = errMsg(e); if (m !== 'rejected') toast(t('tx_fail', { e: m }), 'err', 9000);
    return false;
  }
}

// ------------------------------------------------------------------ 数据
const fl3 = (w) => { const x = ethers.formatUnits(w, 18); const [i, f = ''] = x.split('.'); const r = (i + '.' + f.slice(0, 3).padEnd(3, '0')).replace(/0+$/, '').replace(/\.$/, ''); return r === '' ? '0' : r; };
const todayNum = () => Math.floor(Date.now() / 1000 / 86400);
const ORDER_PCT = PROMO ? 69n : 99n; // 每笔买入里排队每日买币的比例
// ---- 全网销毁：累计 = 死亡地址余额（链上实时）；昨日 = 同步程序存的 burn.json（按马来西亚时间分天）
let BF = { d: null, t: 0 };
// ---- 补最新数据：文件里的数据最多晚几分钟，这里再读链上「文件之后」的日志补上（读不到就用文件的，不影响显示）
const DEADA = '0x000000000000000000000000000000000000dEaD';
async function tailLogs(filter, from, to) {
  if (to - from > 9000 || to < from) return to < from ? [] : null; // 文件太旧，免费节点读不到，就不补了
  const out = [];
  for (let a = from; a <= to; a += 3000) {
    const b = Math.min(to, a + 2999); let got = null;
    for (let k = 0; k < 3 && got === null; k++) { try { got = await rp.getLogs({ ...filter, fromBlock: a, toBlock: b }); } catch (e) { await sleep(500 * (k + 1)); } }
    if (got === null) return null;
    out.push(...got);
  }
  return out;
}
const BLK_TS = {};
async function blockTime(n) { if (BLK_TS[n]) return BLK_TS[n]; const b = await rp.getBlock(n); BLK_TS[n] = b.timestamp; return b.timestamp; }
let BTL = { head: 0, extra: 0n, t: 0 };
async function burnTail(f, day) {
  if (Date.now() - BTL.t < 45000 && BTL.last === f.last) return BTL.extra;
  const head = await rp.getBlockNumber();
  const ls = await tailLogs({ address: A.token, topics: [ethers.id('Transfer(address,address,uint256)'), null, ethers.zeroPadValue(DEADA, 32)] }, f.last + 1, head - 1);
  let extra = 0n;
  if (ls) for (const g of ls) { const ts = await blockTime(g.blockNumber); if (Math.floor((ts + 28800) / 86400) === day) extra += BigInt(g.data); }
  BTL = { head, extra, t: Date.now(), last: f.last }; return extra;
}
async function burnYesterday() {
  if (!BF.d || Date.now() - BF.t > 300000) {
    const cfg = ((typeof window !== 'undefined' && window.APP_CONFIG) || {});
    const urls = (cfg.dataBase ? [cfg.dataBase + 'burn.json'] : []).concat(['burn.json']);
    for (const u of urls) {
      try {
        const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' }); if (!r.ok) continue;
        const f = await r.json();
        if (!f || f.v !== 1 || Number(f.chain) !== CHAIN_ID || !f.days || String(f.token || '').toLowerCase() !== String(A.token).toLowerCase()) continue;
        BF = { d: f, t: Date.now() }; break;
      } catch (e) {}
    }
  }
  if (!BF.d) return null;
  const day = Math.floor((Date.now() / 1000 + 28800) / 86400) - 1;
  let extra = 0n; try { extra = await burnTail(BF.d, day); } catch (e) {}
  return BigInt(BF.d.days[String(day)] || '0') + extra;
}
function burnCard(d) {
  d = d || S.d || {};
  const v = (x) => (x == null ? '—' : num(x, 0));
  return `<div class="card"><div class="row muted sm"><span>${t('burn_h')}</span></div><div class="row"><div><div class="xs muted">${t('burn_total')}</div><div class="big-n m">${v(d.burned)} <small>${BRAND}</small></div></div><div style="text-align:right"><div class="xs muted">${t('burn_yest')}</div><div class="big-n m">${v(d.burnYest)} <small>${BRAND}</small></div></div></div></div>`;
}
async function loadPublic() {
  if (!configured) return;
  const d = S.d;
  const [bp0, rs, t0, burned0, burnY] = await Promise.all([safe(R.guard.bnbPrice(), d.bnbPrice || 0n), safe(R.pair.getReserves(), null), safe(R.pair.token0(), null), safe(R.token.balanceOf('0x000000000000000000000000000000000000dEaD'), d.burned), safe(burnYesterday(), null)]);
  d.bnbPrice = bp0; d.burned = burned0; if (burnY !== null) d.burnYest = burnY;
  if (rs && t0) { const k0 = t0.toLowerCase() === A.token.toLowerCase(); d.rToken = k0 ? rs[0] : rs[1]; d.rBnb = k0 ? rs[1] : rs[0]; }
}
async function loadUser() {
  if (!configured || !S.account) return;
  const d = S.d, u = S.account;
  const [m, usdtBal, bnbBal, nodes, earned, pLP, pHold, pNode, wHold, units, orders, lpTotal, reinv, lockN, lpRec0] = await Promise.all([
    safe(R.ledger.members(u), null), safe(R.usdt.balanceOf(u), 0n), safe(rp.getBalance(u), 0n),
    safe(R.dist.nodes(u), 0n), safe(R.dist.nodeEarnedUsdt(u), 0n),
    safe(R.dist.pendingOf(0, u), 0n), safe(R.dist.pendingOf(1, u), 0n), safe(R.dist.pendingOf(2, u), 0n),
    safe(R.dist.weight(1, u), 0n),
    safe(R.lpm.units(u), 0n), safe(R.factory.ordersOf(u), []), safe(R.pair.totalSupply(), 0n),
    safe(R.entry.reinvest(u), 0n), safe(R.lock.count(u), 0n), safe(R.lpm.recU(u), 0n),
  ]);
  d.lpRec = lpRec0;
  d.m = m; d.usdtBal = usdtBal; d.bnbBal = bnbBal; d.nodes = nodes; d.nodeEarned = earned;
  d.pLP = pLP; d.pHold = pHold; d.pNode = pNode; d.units = units; d.lpTotal = lpTotal; d.reinv = reinv; d.wHold = wHold;
  // 订单
  const today = todayNum();
  d.orders = await Promise.all(orders.map(async (addr, i) => {
    const o = orderR(addr);
    const [days, start, perDay, tracked, closed, settled, round] = await Promise.all([
      safe(o.daysDone(), 0n), safe(o.startDay(), 0n), safe(o.perDay(), 0n), safe(o.tracked(), 0n),
      safe(o.closed(), false), safe(o.settled(), false), safe(o.round(), 0n),
    ]);
    const due = Math.min(365, today - Number(start) + 1);
    return { addr, n: i + 1, days: Number(days), start: Number(start), size: (perDay * 365n * 100n) / ORDER_PCT + 1825n * 0n, tracked, closed, settled, round: Number(round), boughtToday: Number(days) >= due };
  }));
  // 锁币
  const nLock = Number(lockN);
  d.locks = await Promise.all(Array.from({ length: nLock }, (_, i) => safe(R.lock.itemOf(u, i), null).then((x) => (x ? { id: i, amount: x[0], unlockAt: Number(x[1]), sold: x[2] } : null))));
  d.locks = d.locks.filter(Boolean);
  // 活跃奖金（只有 Orbit）
  d.bonusMonths = []; d.bonusTotal = 0n; d.refsNow = 0; d.month = 0; d.nextSettle = 0;
  if (PROMO) {
    const [month, nextSettle] = await Promise.all([safe(R.bonus.currentMonth(), 0n), safe(R.bonus.nextToSettle(), 0n)]);
    d.month = Number(month); d.nextSettle = Number(nextSettle);
    const ks = []; for (let k = d.nextSettle - 1; k >= Math.max(0, d.nextSettle - 6); k--) ks.push(k);
    const [bps, refsN] = await Promise.all([Promise.all(ks.map((k) => safe(R.bonus.pending(k, u), [0n, 0n]))), safe(R.bonus.refs(d.month, u), 0n)]);
    ks.forEach((k, i) => { const p = bps[i]; if (p[1] > 0n) d.bonusMonths.push({ month: k, shares: Number(p[0]), amount: p[1] }); });
    d.bonusTotal = d.bonusMonths.reduce((a, x) => a + x.amount, 0n);
    d.refsNow = Number(refsN);
  }
  d.sponsor = m && m.registered ? m.sponsor : ZERO;
}
// 给用户看的数字：直接按「当前池子 + 当前价格」算，实时的
function live() {
  const d = S.d; if (!d.rToken || !d.rBnb || !d.bnbPrice) return;
  const usd = (b) => (b * d.bnbPrice) / E18;
  d.bnbU = usd;
  d.lpVal = d.lpTotal > 0n ? usd((2n * d.rBnb * (d.units || 0n)) / d.lpTotal) : 0n;
  d.tokBnb = (e) => (e * d.rBnb) / d.rToken;
  d.tokU = (e) => usd((e * d.rBnb) / d.rToken);
}
async function refresh() {
  if (S.loading) return;
  S.loading = true;
  try { await Promise.all([loadPublic(), loadUser(), syncTime()]); live(); S.ready = true; }
  finally { S.loading = false; }
  render();
  if (!S.phTried) { S.phTried = true; loadPriceHist(); }
  maybeBonusModal();
  if (S.account && S.ready && !S.histLoading) {
    const c = histCacheGet();
    if (!c) { if (!S.histTried) { S.histTried = true; loadHistory(); } }
    else { try { if (await histFileApply(c, S.account)) { try { localStorage.setItem(PFX + 'hist4_' + CHAIN_ID + '_' + A.ledger + '_' + S.account, JSON.stringify(c)); } catch (e) {} S.hist = null; } } catch (e) {} if (!S.hist) await histShow(c); histApplyNew(); }
  }
}

// ---- 团队（读 Registered 事件，本地缓存；只有 Orbit）
async function regsFileGet() {
  const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
  const urls = (cfg.dataBase ? [cfg.dataBase + 'regs.json'] : []).concat(['regs.json']);
  let best = null;
  for (const u of urls) {
    try {
      const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) continue;
      const f = await r.json();
      if (!f || f.v !== 1 || Number(f.chain) !== CHAIN_ID || !Array.isArray(f.regs) || !Number.isFinite(f.last)) continue;
      if (String(f.ledger || '').toLowerCase() !== String(A.ledger).toLowerCase()) continue;
      if (!best || f.regs.length > best.regs.length) best = f;
    } catch (e) {}
  }
  return best;
}
async function loadTeam(force) {
  if (!configured || !S.account || !PROMO) return;
  const key = PFX + 'team_' + CHAIN_ID + '_' + A.ledger;
  let cache = { last: NET.startBlock - 1, regs: [] };
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.regs && !force) cache = c; } catch (e) {}
  // 名单文件（同步程序整理的完整名单）：和本机记录合并取并集
  let haveFile = false;
  try {
    const f = await regsFileGet();
    if (f) {
      const have = new Set(cache.regs.map((x) => lc(x[0])));
      f.regs.forEach((x) => { try { if (!have.has(lc(x[0]))) { have.add(lc(x[0])); cache.regs.push([ethers.getAddress(x[0]), ethers.getAddress(x[1])]); } } catch (e) {} });
      cache.last = Math.max(cache.last, f.last); haveFile = true;
    }
  } catch (e) {}
  const head = await rp.getBlockNumber();
  const STEP = 4000;
  const jobs = [];
  for (let f = cache.last + 1; f <= head; f += STEP) jobs.push([f, Math.min(head, f + STEP - 1)]);
  const out = []; let scanned = true;
  const seenU = new Set(cache.regs.map((x) => lc(x[0])));
  for (let i = 0; i < jobs.length; i += 6) {
    const part = await Promise.all(jobs.slice(i, i + 6).map((j) => safe(R.ledger.queryFilter(R.ledger.filters.Registered(), j[0], j[1]), null)));
    if (part.some((x) => x === null)) { scanned = false; break; }
    part.forEach((p) => p.forEach((l) => { if (!seenU.has(lc(l.args.user))) { seenU.add(lc(l.args.user)); out.push([l.args.user, l.args.sponsor]); } }));
  }
  // 尾部扫不到时：有名单文件或本机记录就先用着，没有任何数据才报错
  if (!scanned && !haveFile && !cache.regs.length) { return S.team ? null : (S.team = { err: true }); }
  cache.regs = cache.regs.concat(out); if (scanned) cache.last = head;
  try { localStorage.setItem(key, JSON.stringify(cache)); } catch (e) {}
  const kids = {};
  cache.regs.forEach(([u, s]) => { (kids[s] = kids[s] || []).push(u); });
  const me = S.account;
  const direct = kids[me] || [];
  let total = 0; const seen = new Set([me]); const q = [me];
  while (q.length) { const x = q.shift(); (kids[x] || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); total++; q.push(c); } }); }
  const members = await Promise.all(direct.map((u) => safe(R.ledger.members(u), null)));
  S.team = { direct: direct.map((u, i) => ({ u, bought: !!(members[i] && members[i].hasBought) })), total };
  render();
}

// ------------------------------------------------------------------ 渲染
const ICON = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>', buy: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 9.5c0-1 1.3-1.7 3-1.7s3 .7 3 1.8-1.3 1.5-3 1.9-3 .8-3 1.9 1.3 1.8 3 1.8 3-.7 3-1.7"/>',
  lp: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>', team: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.500 2.700-6 6-6s6 2.500 6 6M16 5.500a3 3 0 0 1 0 5.500M18 14.500c2 .8 3 2.700 3 5.500"/>',
  rules: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>' };
const ICON_O = {
  home: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>', buy: '<circle cx="12" cy="12" r="9"/><path d="M12 17V7M7.5 11.5 12 7l4.5 4.5"/>',
  lp: '<path d="M12 3C8 9 5 12 5 15.5a7 7 0 0 0 14 0C19 12 16 9 12 3z"/>', team: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 14c3 0 5.5 1.5 5.5 5"/>',
  rules: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>' };
const ICON_S = {
  home: '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 4a6 6 0 1 1-6 6 6 6 0 0 1 6-6zm0 3a3 3 0 1 0 3 3 3 3 0 0 0-3-3z"/>', buy: '<path d="M12 2l2.6 6.4L21 9l-5 4.5L17.5 21 12 17.3 6.5 21 8 13.5 3 9l6.4-.6z"/>',
  lp: '<path d="M2 14c3-4 5-4 8 0s5 4 8 0l4-3v9H2z"/><path d="M2 8c3-4 5-4 8 0s5 4 8 0l4-3v2l-4 3c-3 4-5 4-8 0s-5-4-8 0z"/>', team: '<path d="M12 2l8 4.5v9L12 20l-8-4.5v-9z" opacity=".55"/><circle cx="12" cy="11" r="3.2"/><circle cx="12" cy="2.8" r="1.8"/><circle cx="19.5" cy="15" r="1.8"/><circle cx="4.5" cy="15" r="1.8"/>',
  rules: '<path d="M4 4h7a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4zM20 4h-3a3 3 0 0 0-3 3v14a3 3 0 0 1 3-3h3z"/>' };
function nav() {
  const items = [['home', 'nav_home'], ['buy', 'nav_buy'], ['lp', 'nav_lp']];
  if (PROMO) items.push(['team', 'nav_team']);
  items.push(['rules', 'nav_rules']);
  const on = (k) => S.page === k || (k === 'buy' && S.page === 'node');
  if (LAY === 's') return `<nav class="nav-s">${items.map(([k, l]) => `<a data-act="go" data-p="${k}" class="${on(k) ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="currentColor">${ICON_S[k]}</svg><span>${t(l)}</span></a>`).join('')}</nav>`;
  return `<nav class="nav-o">${items.map(([k, l]) => `<a data-act="go" data-p="${k}" class="${on(k) ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON_O[k]}</svg>${t(l)}</a>`).join('')}</nav>`;
}
function header() {
  const net = S.account ? `<span class="pill">${short(S.account)}</span>` : '';
  return `<header><img src="logo.png" alt="${BRAND}" class="logo"><span class="word3d" style="font-size:26px;margin-left:8px;margin-right:auto">${BRAND.toUpperCase()}</span><div class="hr">${net}
    <button class="globe" data-act="langmenu" aria-label="language"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F5B942" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg></button></div></header>
    <div id="langmenu" class="langmenu" ${S.langOpen ? '' : 'hidden'}>${LANGS.map(([c, n]) => `<div data-act="lang" data-l="${c}" class="${c === S.lang ? 'sel' : ''}">${n}</div>`).join('')}</div>`;
}
function connectCard() {
  if (!configured) return `<div class="card"><div class="warn">${t('not_ready')}</div></div>`;
  return `<div class="card center"><button class="btn gold big" data-act="connect" ${S.connecting ? 'disabled' : ''}>${S.connecting ? t('connecting') : t('connect')}</button></div>`;
}
function bar(pct, col) { return `<div class="bar"><div style="width:${Math.max(0, Math.min(100, pct))}%;background:${col || '#F5B942'}"></div></div>`; }

function landing() {
  const f = [['◎', 'f1h', 'f1p'], ['◆', 'f2h', 'f2p'], ['★', 'f3h', 'f3p'], ['▲', 'f4h', 'f4p']];
  return `<div class="hero-top"><img src="logo.png" alt="${BRAND}" class="hero-ring"><div class="word3d" style="font-size:54px">${BRAND.toUpperCase()}</div><div class="tag">${t('hero_tag')}</div></div>`
    + f.map(([ic, h, p]) => `<div class="card"><div class="feat"><div class="ic">${ic}</div><div><b>${t(h)}</b><p>${t(p)}</p></div></div></div>`).join('') + burnCard(S.d) + connectCard();
}
const lc = (x) => String(x || '').toLowerCase();

// ---- 历史记录
function histCat(r) {
  const [k, n] = r.k.split(':');
  if (k === 'ledger') return n === 'Invested' ? 'buy' : 'reg';
  if (k === 'entryRef') return n === 'Bought' ? 'ref' : n === 'Reinvested' ? 'reinv' : 'reinvadd';
  if (k === 'lpm') return 'lp';
  if (k === 'nodes') return 'node';
  if (k === 'dist') return r.a[0] === '0' ? 'lpclaim' : r.a[0] === '2' ? 'nodeclaim' : 'holdclaim';
  if (k === 'bonus') return 'bonus';
  if (k === 'lock') return 'lock';
  if (k === 'order') return n === 'Bought' ? 'daily' : 'sell';
  return '';
}
function histBlock(titleKey, cats) {
  const h = S.hist;
  const rows = h ? h.rows.filter((r) => cats.includes(histCat(r)) || (r.k === 'order:Bought' && r.a[3] === 'true' && cats.includes('sell'))).map((r) => ({ r, tx: histText(r) })).filter((x) => x.tx) : [];
  const open = S.hOpen[titleKey], lim = open ? 200 : 5;
  const row = ({ r, tx }) => `<div class="hrow"><span style="flex:1">${esc(tx)}<div class="xs muted">${h.ts[r.b] ? new Date(h.ts[r.b] * 1000).toLocaleString(LOCALES[S.lang] || 'en-US') : '#' + r.b}</div></span><a target="_blank" rel="noopener" href="${NET.explorer}/tx/${esc(r.tx)}">${t('view')}</a></div>`;
  return `<div class="card"><div class="row"><div class="h3">${t(titleKey)}</div><span class="tab sm-t" data-act="histrefresh">${t('h_refresh')}</span></div>
    ${S.histLoading && !rows.length ? `<div class="muted center sm">${t('loading')}</div>` : rows.length ? rows.slice(0, lim).map(row).join('') : `<div class="muted center sm">${t('no_history')}</div>`}
    ${rows.length > 5 ? `<div class="center" style="text-align:center"><span class="tab sm-t" data-act="histmore" data-v="${titleKey}">${open ? t('h_less') : t('h_more', { n: rows.length })}</span></div>` : ''}${histOlderBtn()}</div>`;
}

function liveOrders() { return (S.d.orders || []).filter((o) => !o.settled); }
function lockedTotal(d) { return (d.locks || []).filter((x) => !x.sold).reduce((a, x) => a + x.amount, 0n); }
function quotaCard(m) {
  const cap = m.invested * 2n;
  const pct = cap > 0n ? Number((m.income * 10000n) / cap) / 100 : 0;
  return `<div class="card"><div class="row muted sm"><span>${t('quota_title')}</span><span>${t('round', { n: m.round })}</span></div>
    <div class="big-n">${num(m.income)} <small>/ ${num(cap)} U</small></div>${bar(pct)}
    <div class="row sm"><span class="muted">${t('invested', { x: num(m.invested) })}</span><span class="teal">${t('remain', { x: num(cap > m.income ? cap - m.income : 0n) })}</span></div></div>`;
}
function nodeCard(d) {
  if (!(d.nodes > 0n)) return '';
  const ncap = d.nodes * 300n * E18;
  return `<div class="card"><div class="row muted sm"><span>${t('node_quota', { n: d.nodes })}</span><span>${t('dividend')}</span></div>
    <div class="big-n m">${num(d.nodeEarned)} <small>/ ${num(ncap)} U</small></div>${bar(ncap > 0n ? Number((d.nodeEarned * 10000n) / ncap) / 100 : 0, '#5EEAD4')}</div>`;
}
function ordersBlock(d) {
  let h = '';
  const manual = S.mode === 'manual';
  const lv = liveOrders().slice().reverse();
  const totInv = lv.reduce((x, o) => x + o.size, 0n), totTok = lv.reduce((x, o) => x + o.tracked, 0n);
  h += `<div class="row" style="margin-top:4px"><div class="h2">${t('my_orders')}</div><span class="row g8" style="gap:8px"><span class="chip">${manual ? t('daily_manual') : t('daily_auto')}</span>${lv.length ? `<span class="cnt-pill">${t('pill_orders', { n: lv.length })}</span>` : ''}</span></div>`;
  if (!lv.length) h += `<div class="card muted center">${t('no_orders')}</div>`;
  else {
    h += `<div class="card hero"><div class="row muted sm"><span>${t('total_invest')}</span><span>${t('total_ever')}</span></div>
      <div class="row"><span class="big-n m">${num(totInv, 0)} <small>U</small></span><span class="big-n m w">${num(totTok, 0)}</span></div>
      <div class="row xs"><span></span><span class="teal">${d.tokU ? t('ever_worth', { x: num(d.tokU(totTok)) }) : ''}</span></div>
      <div class="btns2"><button class="btn gold big" data-act="sellopen" ${totTok > 0n ? '' : 'disabled'}>${t('sell_all')}</button><button class="btn dark big" data-act="detopen" data-v="orders">${t('detail_label')}</button></div></div>`;
    if (S.sellOpen) h += sellPanel(S.sellOnly ? ((liveOrders().find((o) => o.addr === S.sellOnly) || {}).tracked || 0n) : totTok, S.sellOnly);
    if (manual) { const todo = lv.filter((o) => !o.closed && !o.boughtToday); h += `<button class="btn dark big" data-act="buytoday" ${todo.length ? '' : 'disabled'}>${t('btn_buy_today')}</button>`; }
    
  }
  return h;
}
function divCard(d) {
  const bm = d.bonusMonths || [], anyDiv = d.pLP > 0n || d.pHold > 0n || d.pNode > 0n || bm.length > 0;
  return `<div class="card"><div class="h3">${t('my_div')}</div>
    ${divRow(t('lp_div'), d.pLP, 'BNB', d.units > 0n && d.lpVal < 200n * E18)}${divRow(t('hold_div'), d.pHold, 'BNB', false)}${divRow(t('node_div'), d.pNode, BRAND, false)}
    ${PROMO ? `<div class="row"><span class="muted">${t('bonus_last')}</span><span class="teal">${num(d.bonusTotal || 0n)} U</span></div>` : ''}
    <button class="btn ${anyDiv ? 'gold' : 'dark'}" data-act="claimall" ${anyDiv ? '' : 'disabled'} style="margin-top:6px">${t('claim_all')}</button></div>`;
}
function histAll() { return histBlock('hs_daily', ['daily']) + histBlock('hs_sell', ['sell']) + histBlock('hs_claim', ['lpclaim', 'holdclaim', 'nodeclaim', 'bonus']) + histBlock('hs_reinv', ['reinv', 'reinvadd']); }
function exitWarnCard(m) {
  if (!m || !m.registered || !(m.invested > 0n)) return '';
  const left = m.invested * 2n - m.income;
  if (!(left > 0n && left <= 10n * E18)) return '';
  return `<div class="card" style="border:1px solid #ff9f43;background:rgba(80,40,0,.55);color:#ffd9a8"><div class="sm" style="line-height:1.5">${t('exit_warn', { x: num(left, 2) })}</div><button class="btn gold" data-act="exitgo" style="margin-top:8px">${t('exit_btn')}</button></div>`;
}
function pageHome() {
  if (!S.account) return landing();
  const d = S.d; if (!S.ready || !d.m) return `<div class="card center muted">${t('loading')}</div>`;
  const m = d.m; let h = '';
  if (!m.registered) h += `<div class="card"><div class="muted sm">${t('register_hint')}</div><button class="btn dark" data-act="register" style="margin-top:10px">${t('register_btn')}</button></div>`;
  h += exitWarnCard(m);
  if (LAY === 'o') {
    h += priceCardO() + burnCard(d) + tilesO(d, m) + assetsCard(d) + quotaCard(m) + reinvestCard(d) + nodeCard(d) + ordersBlock(d) + lockCard(d) + divCard(d) + histEntry();
  } else {
    h += heroS(d) + stripS() + segS();
    const tb = S.sTab || 'assets';
    if (tb === 'assets') h += assetsCard(d, true) + burnCard(d) + lockCard(d) + divCard(d);
    else if (tb === 'quota') h += quotaCard(m) + nodeCard(d);
    else if (tb === 'reinv') h += reinvestCard(d);
    else h += ordersBlock(d) + histEntry();
  }
  return h;
}
function assetsTotal(d) {
  const uv = (v) => (d.bnbU ? d.bnbU(v) : 0n);
  const lv = liveOrders();
  const tokTot = lv.reduce((x, o) => x + o.tracked, 0n);
  const tokU = d.tokU ? d.tokU(tokTot) : 0n, lockU = d.tokU ? d.tokU(lockedTotal(d)) : 0n, lpU = d.lpVal || 0n;
  const divB = (d.pLP || 0n) + (d.pHold || 0n), divU = uv(divB) + (d.tokU ? d.tokU(d.pNode || 0n) : 0n);
  return { total: (d.usdtBal || 0n) + uv(d.bnbBal || 0n) + tokU + lockU + lpU + divU + (d.reinv || 0n), uv, tokTot, tokU, lockU, lpU, divB, divU };
}
function assetsCard(d, noHead) {
  const { total, uv, tokTot, tokU, lockU, lpU, divB, divU } = assetsTotal(d);
  const row = (k, a, u) => `<div class="row"><span class="muted">${t(k)}</span><span>${a}<div class="xs teal" style="text-align:right">≈ ${num(u)} U</div></span></div>`;
  return `<div class="card hero">${noHead ? '' : `<div class="row muted sm"><span>${t('asset_title')}</span></div>
    <div class="big-n">${num(total)} <small>U</small></div>`}
    ${row('asset_usdt', num(d.usdtBal || 0n) + ' USDT', d.usdtBal || 0n)}
    ${row('asset_bnb', num(d.bnbBal || 0n, 4) + ' BNB', uv(d.bnbBal || 0n))}
    ${row('asset_ever', num(tokTot, 0) + ' ' + BRAND, tokU)}
    ${row('asset_lock', num(lockedTotal(d), 0) + ' ' + BRAND, lockU)}
    ${row('asset_lp', '', lpU)}
    ${row('asset_reinv', num(d.reinv || 0n) + ' U', d.reinv || 0n)}
    ${row('asset_div', num(divB, 4) + ' BNB' + ((d.pNode || 0n) > 0n ? ' + ' + num(d.pNode, 0) + ' ' + BRAND : ''), divU)}</div>`;
}
function divRow(label, amt, unit, warn) {
  return `<div class="row"><span class="muted">${label}</span><span>${num(amt, unit === 'BNB' ? 5 : 0)} ${unit}${warn ? `<div class="xs muted">${t('need200')}</div>` : ''}</span></div>`;
}
function reinvestCard(d) {
  const bal = d.reinv || 0n, ok = bal >= 50n * E18;
  const def = ok ? fl3(bal) : '';
  if (S.reAmt === '' && ok) S.reAmt = def;
  return `<div class="card ${ok ? 'gold-b' : ''}"><div class="row"><div class="h3">${t('reinv_title')}</div><span class="big-n m">${num(bal)} <small>U</small></span></div>
    <div class="xs muted" style="line-height:1.6">${t('reinv_note')}</div>
    ${ok ? `<div class="inp"><input id="reamt" inputmode="decimal" value="${esc(S.reAmt)}"><span class="muted">U</span><span class="tab sm-t" data-act="remax">MAX</span></div>
    <div class="xs teal">${t('reinv_gain', { x: num(BigInt(Math.floor((parseFloat(S.reAmt) || 0) * 1000)) * 2n * E18 / 1000n) })}</div>
    <button class="btn gold big" data-act="reinvgo">${t('reinv_btn')}</button>` : `<div class="xs warn">${t('reinv_short', { x: num(50n * E18 - bal) })}</div>
    <button class="btn dark big" disabled>${t('reinv_btn')}</button>`}</div>`;
}
function lockCardOld(d) {
  const items = (d.locks || []);
  if (!items.length) return '';
  const now = Math.floor(Date.now() / 1000) + TOFF;
  return `<div class="card"><div class="h3">${t('lock_title')}</div><div class="xs muted">${t('lock_note')}</div>
    ${items.map((x) => {
      const ready = now >= x.unlockAt;
      const dt = new Date(x.unlockAt * 1000).toLocaleDateString(LOCALES[S.lang] || 'en-US');
      return `<div class="row"><span>${num(x.amount, 0)} ${BRAND}${d.tokU ? `<div class="xs teal">≈ ${num(d.tokU(x.amount))} U</div>` : ''}</span>${x.sold ? `<span class="muted sm">${t('lock_sold')}</span>` : ready ? `<button class="btn gold sm-b" data-act="locksell" data-id="${x.id}">${t('lock_sell')}</button>` : `<span class="muted sm">${t('lock_until', { d: dt })}</span>`}</div>`;
    }).join('')}</div>`;
}
function orderCard(o) {
  return `<div class="card"><div class="row"><b>${t('order_n', { n: o.n, x: num(o.size, 0) })}</b><span class="teal">${t('days_bought', { d: o.days })}</span></div>
    ${bar((o.days / 365) * 100)}
    <div class="row sm muted"><span>${t('holding', { x: num(o.tracked, 0) })}${S.d.tokU ? ' ≈ ' + num(S.d.tokU(o.tracked)) + ' U' : ''}</span><span>${o.closed ? t('order_done') : o.boughtToday ? t('today_done') : t('today_pending')}</span></div></div>`;
}
function sellPanel(total, only) {
  return `<div class="card gold-b" id="sellpanel"><div class="h3">${only ? t('sell_one', { n: (liveOrders().find((o) => o.addr === only) || {}).n }) : t('sell_all')}</div>
    <div class="row g8"><span class="tab ${S.sellUsdt ? 'on' : ''}" data-act="sellto" data-v="1">${t('to_usdt')}</span><span class="tab ${S.sellUsdt ? '' : 'on'}" data-act="sellto" data-v="0">${t('to_bnb')}</span></div>
    <div class="row g8">${[25, 50, 75, 100].map((p) => `<span class="tab sm-t ${S.sellPct === p ? 'on' : ''}" data-act="sellpct" data-v="${p}">${p}%</span>`).join('')}</div>
    <div class="row"><span class="muted">${t('sell_amount')}</span><span id="sellamt">${num((total * BigInt(S.sellPct)) / 100n, 0)} ${BRAND}</span></div>
    <div class="row"><span class="muted">${t('est_out')}</span><span class="teal" id="sellest">…</span></div>
    <div class="xs muted">${t('sell_note')}</div><div class="xs muted">${t('sell_all_note')}</div>
    <button class="btn gold big" data-act="sellgo">${t('confirm_sell')}</button></div>`;
}

// ------------------------------------------------------------------ 版面和币价图
// Orbit = 'o'（图表型首页）；Spira = 's'（资产型首页）
const LAY = PROMO ? 'o' : 's';
document.documentElement.classList.add('lay-' + LAY);

const SYNC_T = ethers.id('Sync(uint112,uint112)');
const PHK = () => PFX + 'ph2_' + CHAIN_ID + '_' + A.pair;
function fmtPrice(u) {
  if (!u || !isFinite(u)) return '0';
  const dp = u >= 1 ? 4 : Math.min(18, Math.ceil(-Math.log10(u)) + 3);
  return u.toFixed(dp).replace(/0+$/, '').replace(/\.$/, '');
}
function curPriceU() {
  const d = S.d; if (!d.rToken || !d.rBnb || !d.bnbPrice) return 0;
  return (Number(d.rBnb) / Number(d.rToken)) * Number(ethers.formatUnits(d.bnbPrice, 18));
}
const chgText = (v) => (v > 0.04 ? '▲ +' + v.toFixed(1) + '%' : v < -0.04 ? '▼ ' + v.toFixed(1) + '%' : '0%');
const chgCls = (v) => (v > 0.04 ? 'up' : v < -0.04 ? 'down' : '');

// 价格历史：读池子的 Sync 事件（每次买卖都会有一条），本地缓存，每次只补新的
async function loadPriceHist() {
  if (!configured || S.phLoading) return;
  loadPriceFile();
  S.phLoading = true;
  try {
    let c = { last: NET.startBlock - 1, pts: [] };
    try { const x = JSON.parse(localStorage.getItem(PHK()) || 'null'); if (x && Array.isArray(x.pts)) c = x; } catch (e) {}
    S.ph = c;
    const t0 = await safe(R.pair.token0(), null); if (!t0) return;
    const k0 = t0.toLowerCase() === A.token.toLowerCase();
    const head = await rp.getBlockNumber();
    S.phHead = head;
    const jobs = [];
    for (let f = c.last + 1; f <= head; f += 20000) jobs.push([f, Math.min(head, f + 19999)]);
    const getL = async (a, b, depth) => {
      try { return await rp.getLogs({ address: A.pair, topics: [SYNC_T], fromBlock: a, toBlock: b }); }
      catch (e) {
        if (b - a < 1500 || depth > 4) throw e;
        const m = Math.floor((a + b) / 2);
        return (await getL(a, m, depth + 1)).concat(await getL(m + 1, b, depth + 1));
      }
    };
    const out = [];
    for (let i = 0; i < jobs.length; i += 4) {
      const part = await Promise.all(jobs.slice(i, i + 4).map((j) => getL(j[0], j[1], 0)));
      part.forEach((ls) => ls.forEach((l) => {
        const r0 = BigInt('0x' + l.data.slice(2, 66)), r1 = BigInt('0x' + l.data.slice(66, 130));
        const rt = k0 ? r0 : r1, rw = k0 ? r1 : r0;
        if (rt > 0n) out.push([l.blockNumber, Number(rw) / Number(rt)]);
      }));
    }
    c.pts = c.pts.concat(out); c.last = head;
    if (c.pts.length > 2000) { const k = Math.ceil(c.pts.length / 2000); c.pts = c.pts.filter((_, i) => i % k === 0 || i === c.pts.length - 1); }
    try { localStorage.setItem(PHK(), JSON.stringify(c)); } catch (e) {}
    S.ph = c; S.phOk = true; render();
    if (!S.bps) { // 出块速度（用来把「1天/7天/30天」换成区块数）；取不到就用默认值，不影响画图
      try {
        const back = Math.max(1, head - 20000);
        const lim = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 6000))]);
        const [b1, b0] = await lim(Promise.all([rp.getBlock(head), rp.getBlock(back)]));
        if (b1 && b0 && b1.timestamp > b0.timestamp) { S.bps = (head - back) / (b1.timestamp - b0.timestamp); render(); }
      } catch (e) {}
    }
  } catch (e) { S.phErr = true; } finally { S.phLoading = false; }
}
// ---- 价格文件：同步程序存的「链上每次成交后的价格」，网页只读它，按真实时间画线
let PF = { d: null, t: 0 };
async function loadPriceFile() {
  if (PF.d && Date.now() - PF.t < 60000) return;
  const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
  const urls = (cfg.dataBase ? [cfg.dataBase + 'price.json'] : []).concat(['price.json']);
  for (const u of urls) {
    try {
      const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' }); if (!r.ok) continue;
      const f = await r.json();
      if (!f || f.v !== 1 || Number(f.chain) !== CHAIN_ID || !Array.isArray(f.pts) || String(f.pair || '').toLowerCase() !== String(A.pair).toLowerCase()) continue;
      try { // 补上文件之后的最新成交（读链上 Sync 日志）
        const head = await rp.getBlockNumber();
        const ls = await tailLogs({ address: A.pair, topics: [ethers.id('Sync(uint112,uint112)')] }, f.last + 1, head - 1);
        if (ls && ls.length) {
          const k0 = String(await R.pair.token0()).toLowerCase() === String(A.token).toLowerCase();
          for (const g of ls) {
            const r0 = BigInt('0x' + g.data.slice(2, 66)), r1 = BigInt('0x' + g.data.slice(66, 130));
            const rt = k0 ? r0 : r1, rw = k0 ? r1 : r0; if (rt <= 0n) continue;
            const ts = await blockTime(g.blockNumber), ratio = (Number(rw) / Number(rt)).toPrecision(10), lp = f.pts[f.pts.length - 1];
            if (lp && Number(lp[0]) === ts) lp[1] = ratio; else f.pts.push([ts, ratio]);
          }
        }
      } catch (e) {}
      PF = { d: f, t: Date.now() }; render(); break;
    } catch (e) {}
  }
}
function priceSeries(range) {
  const bnbP = Number(ethers.formatUnits(S.d.bnbPrice || 0n, 18)), cur = curPriceU();
  if (!S.ph) { try { const x = JSON.parse(localStorage.getItem(PHK()) || 'null'); if (x && Array.isArray(x.pts)) S.ph = x; } catch (e) {} }
  const c = S.ph || { pts: [], last: 0 };
  const head = S.phHead || c.last || 1;
  const secs = { '1d': 86400, '7d': 604800, '30d': 2592000, all: Infinity }[range] || Infinity;
  if (PF.d && PF.d.pts.length) { // 优先用价格文件：起点 = 时间段开始那一刻的价格，终点 = 现在链上价格，中间按真实时间
    const nowT = Math.floor(Date.now() / 1000);
    const all = PF.d.pts.map((q) => [Number(q[0]), Number(q[1]) * bnbP]).filter((q) => q[0] <= nowT && q[1] > 0).sort((a, b) => a[0] - b[0]);
    if (all.length && cur) {
      const from = secs === Infinity ? all[0][0] : nowT - secs;
      let before = null; all.forEach((q) => { if (q[0] <= from) before = q; });
      const inside = all.filter((q) => q[0] > from && q[0] < nowT);
      const startT = before ? from : (inside.length ? inside[0][0] : from), startP = before ? before[1] : (inside.length ? inside[0][1] : cur);
      const pts = [[startT, startP]].concat(before ? inside : inside.slice(1), [[nowT, cur]]);
      return { pts, cur, chg: startP > 0 ? ((cur - startP) / startP) * 100 : 0, empty: all.length < 2, step: true };
    }
  }
  const from = secs === Infinity ? -1 : head - secs * (S.bps || 1.5);
  let pts = c.pts.filter((p) => p[0] >= from).map((p) => [p[0], p[1] * bnbP]);
  if (secs !== Infinity) { const before = c.pts.filter((p) => p[0] < from).pop(); if (before) pts.unshift([from, before[1] * bnbP]); }
  if (cur) pts.push([head, cur]);
  if (pts.length < 2 && cur) pts = [[0, cur], [1, cur]];
  const first = pts[0] ? pts[0][1] : 0;
  return { pts, cur, chg: first > 0 ? ((cur - first) / first) * 100 : 0, empty: c.pts.length === 0 };
}
function chartSvg(w, h, pts, id, step) {
  if (!pts.length) return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}"></svg>`;
  if (pts.length > 140) { const k = Math.ceil(pts.length / 140); pts = pts.filter((_, i) => i % k === 0 || i === pts.length - 1); }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  { const mid = (y0 + y1) / 2, sp = Math.max(y1 - y0, mid * 0.3); y0 = mid - sp / 2; y1 = mid + sp / 2; } // 小波动不放大
  const pad = (y1 - y0) * 0.12; y0 -= pad; y1 += pad;
  const X = (b) => (x1 === x0 ? 0 : ((b - x0) / (x1 - x0)) * w), Y = (v) => h - ((v - y0) / (y1 - y0)) * (h - 6) - 3;
  const line = pts.map((p, i) => (i && step ? X(p[0]).toFixed(1) + ',' + Y(pts[i - 1][1]).toFixed(1) + ' ' : '') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '); // 成交之间价格不变：先画平线，再跳到新价格
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--a)" stop-opacity=".45"/><stop offset="1" style="stop-color:var(--a)" stop-opacity="0"/></linearGradient></defs>
    <g style="stroke:rgba(255,255,255,.12)" stroke-width="1"><line x1="0" y1="${h * 0.25}" x2="${w}" y2="${h * 0.25}" vector-effect="non-scaling-stroke"/><line x1="0" y1="${h * 0.5}" x2="${w}" y2="${h * 0.5}" vector-effect="non-scaling-stroke"/><line x1="0" y1="${h * 0.75}" x2="${w}" y2="${h * 0.75}" vector-effect="non-scaling-stroke"/></g>
    <polygon points="0,${h} ${line} ${w},${h}" fill="url(#${id})"/><polyline points="${line}" fill="none" style="stroke:var(--a)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

// ---- Orbit 首页：大图表 + 四个方块
function priceCardO() {
  const r = S.pRange || '7d', s = priceSeries(r), p = fmtPrice(s.cur);
  const ranges = [['7d', 'p_7d'], ['30d', 'p_30d']];
  return `<div class="card pc"><div class="muted sm">${BRAND} ${t('price_title')}</div>
    <div class="row" style="align-items:baseline"><span class="pr ${p.length > 14 ? 'pr-s' : ''}">${p}</span><span class="chg ${chgCls(s.chg)}">${chgText(s.chg)}</span></div>
    ${chartSvg(370, 170, s.pts, 'pcg', s.step)}
    ${s.empty ? `<div class="xs muted">${t('no_trades')}</div>` : ''}
    <div class="row g8">${ranges.map(([k, l]) => `<span class="tab sm-t ${r === k ? 'on' : ''}" data-act="prange" data-v="${k}">${t(l)}</span>`).join('')}</div></div>`;
}
function tilesO(d, m) {
  const cap = m.invested * 2n;
  const pool = d.bnbU && d.rBnb ? d.bnbU(2n * d.rBnb) : 0n;
  return `<div class="tiles"><div class="tile"><span>${t('tile_asset')}</span><b>${num(assetsTotal(d).total)} U</b></div>
    <div class="tile"><span>${t('pool_val')}</span><b>${num(pool)} U</b></div>
    <div class="tile"><span>${t('asset_usdt')}</span><b>${num(d.usdtBal || 0n)}</b></div>
    <div class="tile"><span>${t('quota_short')}</span><b>${num(m.income)} / ${num(cap)}</b></div></div>`;
}
// ---- Spira 首页：居中大字 + 币价条 + 分页签
function heroS(d) {
  return `<div class="hero-s"><div class="muted">${t('asset_title')}</div><div class="hbig">${num(assetsTotal(d).total)} <small>U</small></div></div>`;
}
function stripS() {
  const s = priceSeries('7d'), p = fmtPrice(s.cur);
  return `<div class="strip-s"><div><div class="muted xs">${BRAND} ${t('price_title')}</div><b class="${p.length > 14 ? 'pr-s' : ''}">${p}</b></div><div class="sp">${chartSvg(150, 46, s.pts, 'spg', s.step)}</div><b class="chg ${chgCls(s.chg)}">${chgText(s.chg)}</b></div>`;
}
function segS() {
  const tb = S.sTab || 'assets';
  return `<div class="seg-s">${[['assets', 'tab_assets'], ['quota', 'tab_quota'], ['reinv', 'tab_reinv'], ['orders', 'tab_orders']].map(([k, l]) => `<span class="${tb === k ? 'on' : ''}" data-act="stab" data-v="${k}">${t(l)}</span>`).join('')}</div>`;
}

function slipRow() { return ''; }
function buyValueU() { const a = parseFloat(S.buyAmt) || 0; if (S.payUsdt) return a; const p = S.d.bnbPrice ? Number(ethers.formatUnits(S.d.bnbPrice, 18)) : 0; return a * p; }
function buyOk() { const v = buyValueU(); return v >= 50.5 || (S.payUsdt && v >= 50); }
function updBuy() {
  const ok = buyOk(), b = $('#buybtn'); if (b) b.disabled = !ok;
  const hnt = $('#buyhint'); if (hnt) hnt.style.visibility = ok ? 'hidden' : 'visible';
  const s3 = $('#step3'); if (s3) s3.classList.toggle('on', ok);
}
function pageBuy() {
  const tabs = `<div class="row g8"><span class="tab ${S.page === 'buy' ? 'on' : ''}" data-act="go" data-p="buy">${t('buy_ever')}</span><span class="tab ${S.page === 'node' ? 'on' : ''}" data-act="go" data-p="node">${t('buy_node')}</span></div>`;
  if (!S.account) return tabs + connectCard();
  const d = S.d; if (!S.ready) return tabs + `<div class="card center muted">${t('loading')}</div>`;
  if (S.page === 'node') return tabs + pageNode();
  const member = d.m && d.m.registered;
  const spon = member ? d.sponsor : getRef() || ZERO;
  const manual = S.mode === 'manual';
  const cur = S.payUsdt ? 'USDT' : 'BNB';
  const ok = buyOk();
  const steps = LAY === 's' ? `<div class="stepper"><span class="on"><b>1</b>${t('step1')}</span><u></u><span class="on"><b>2</b>${t('step2')}</span><u></u><span id="step3" class="${ok ? 'on' : ''}"><b>3</b>${t('step3')}</span></div>` : '';
  const pay = LAY === 's'
    ? `<div class="seg-s"><span class="${S.payUsdt ? 'on' : ''}" data-act="paytoken" data-v="1">${t('pay_usdt')}</span><span class="${S.payUsdt ? '' : 'on'}" data-act="paytoken" data-v="0">${t('pay_bnb')}</span></div>`
    : `<div class="row g8"><span class="tab ${S.payUsdt ? 'on' : ''}" data-act="paytoken" data-v="1">${t('pay_usdt')}</span><span class="tab ${S.payUsdt ? '' : 'on'}" data-act="paytoken" data-v="0">${t('pay_bnb')}</span></div>`;
  return tabs + steps + `<div class="card amtcard">${pay}
    <label class="muted sm" for="amt">${S.payUsdt ? t('amount_usdt') : t('amount_bnb')}</label>
    <div class="inp"><input id="amt" inputmode="decimal" placeholder="0" value="${esc(S.buyAmt)}"><span class="muted">${cur}</span></div>
    <div class="xs muted">${S.payUsdt ? t('balance', { x: num(d.usdtBal) }) : t('balance_bnb', { x: num(d.bnbBal, 4) })}</div>
    <div class="xs teal" id="buyval">${buyValText()}</div>
    <div class="sm warn" id="buyhint" style="visibility:${ok ? 'hidden' : 'visible'}">${t('min50_hint')}</div></div>
    <div class="card" id="alloc">${allocHtml()}</div>
    ${PROMO ? `<div class="card"><div class="row"><span class="muted">${t('sponsor')}</span><span>${spon === ZERO ? t('none') : short(spon)}</span></div></div>` : ''}
    <div class="card"><div class="row"><b>${t('mode_title')}</b></div>
      <div class="row g8"><span class="tab ${!manual ? 'on' : ''}" data-act="mode" data-v="auto">${t('auto')}</span><span class="tab ${manual ? 'on' : ''}" data-act="mode" data-v="manual">${t('manual')}</span></div>
      <div class="xs muted">${t('mode_note')}</div></div>
    <div class="xs muted">${t('tax_note')}</div>
    <button class="btn gold big" id="buybtn" data-act="buygo" ${ok ? '' : 'disabled'}>${t('confirm_buy')}</button>` + histBlock('hs_buy', ['buy', 'reg']);
}
function buyValText() { const u = buyValueU(); if (!u) return ''; return t('buy_value', { x: flN(u, 2).toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: 2 }) }); }
function allocHtml() {
  const u = buyValueU(), cur = S.payUsdt ? 'USDT' : 'BNB', a = parseFloat(S.buyAmt) || 0;
  const f = (pc) => flN((a * pc) / 100, S.payUsdt ? 3 : 5).toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: S.payUsdt ? 3 : 5 });
  const rows = PROMO ? [['a_order', 69], ['a_direct', 10], ['a_bonus', 20], ['a_lock', 1]] : [['a_order', 99], ['a_lock', 1]];
  const title = `<div class="h3">${t('alloc', { x: flN(u, 2).toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: 2 }) })}</div>`;
  const cols = LAY === 'o' ? ['#22E5F0', '#6C7BFF', '#9FF5C8', '#FFB020'] : ['linear-gradient(90deg,#22E5F0,#6C7BFF)', '#F9DE5B'];
  const line = (k, pc, i) => `<div class="row"><span><em class="dot" style="background:${cols[i]}"></em>${t(k, { p: pc })}</span><span>${f(pc)} ${cur}</span></div>`;
  if (LAY === 'o') return title + `<div class="abar">${rows.map(([k, pc], i) => `<i style="width:${pc}%;background:${cols[i]}"></i>`).join('')}</div>` + rows.map(([k, pc], i) => line(k, pc, i)).join('');
  return title + `<div class="row" style="gap:16px"><div class="donut"></div><div class="flex1" style="display:flex;flex-direction:column;gap:8px">${rows.map(([k, pc], i) => line(k, pc, i)).join('')}</div></div>`;
}
function pageNode() {
  const d = S.d; const q = Math.max(1, parseInt(S.nodeQty) || 1);
  const ncap = d.nodes * 300n * E18;
  return `<div class="card"><div class="h3">${t('become_node')}</div><div class="muted sm" style="line-height:1.6">${t('node_desc')}</div>
    <div class="row"><span class="muted">${t('qty')}</span><span class="row g8" style="gap:10px"><button class="btn dark sq" data-act="nodeq" data-v="-1">−</button><b id="nq">${q}</b><button class="btn dark sq" data-act="nodeq" data-v="1">+</button></span><span id="nt">${t('total', { x: q * 100 })}</span></div>
    <div class="xs muted">${t('balance', { x: num(d.usdtBal) })}</div>
    <button class="btn gold big" data-act="nodego">${t('confirm_node')}</button></div>
    <div class="card"><div class="h3">${t('my_node', { n: d.nodes })}</div>
    <div class="row"><span class="muted">${t('claimable')}</span><span>${num(d.pNode, 0)} ${BRAND}</span></div>
    <div class="row"><span class="muted">${t('quota')}</span><span>${num(d.nodeEarned)} / ${num(ncap)} U</span></div>
    ${bar(ncap > 0n ? Number((d.nodeEarned * 10000n) / ncap) / 100 : 0, '#5EEAD4')}
    <button class="btn ${d.pNode > 0n ? 'gold' : 'dark'}" data-act="claimnode" ${d.pNode > 0n ? '' : 'disabled'}>${t('claim_node')}</button></div>
    <div class="xs muted">${t('node_note')}</div>` + histBlock('hs_node', ['node', 'nodeclaim']);
}
// ---- LP
function lpAmtU() { const a = parseFloat(S.lpAmt) || 0, p = S.d.bnbPrice ? Number(ethers.formatUnits(S.d.bnbPrice, 18)) : 0; return S.lpUseUsdt ? a : a * p; }
function lpEstText() {
  const d = S.d, a = parseFloat(S.lpAmt) || 0; if (!a || !d.bnbPrice) return '';
  return t('lp_worth', { x: flN(lpAmtU()).toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: 3 }) });
}
function lpTotU() { return S.d && S.d.lpVal ? parseFloat(ethers.formatUnits(S.d.lpVal, 18)) : 0; }
function remBps() { const v = parseFloat(S.lpRemU), tot = lpTotU(); if (v > 0 && tot > 0) return Math.min(10000, Math.max(1, Math.round((v / tot) * 10000))); return S.lpPct * 100; }
function remWarn() { const v = parseFloat(S.lpRemU), tot = lpTotU(); return v > tot && tot > 0 ? t('rem_max', { x: flN(tot).toLocaleString(LOCALES[S.lang] || 'en-US', { maximumFractionDigits: 3 }) }) : ''; }
// 撤出能拿回多少 BNB：先按比例取回币和 BNB，币再在剩下的池子里卖（收 10% 税）
function remOutBnb(bps) {
  const d = S.d; if (!d.lpTotal || !d.rBnb || !d.rToken || !d.units) return 0n;
  const u = (d.units * BigInt(bps)) / 10000n, w = (d.rBnb * u) / d.lpTotal, e = (d.rToken * u) / d.lpTotal;
  const rW2 = d.rBnb - w, rT2 = d.rToken - e;
  const out = rT2 > 0n && rW2 > 0n ? pcOut((e * (100n - TAXB)) / 100n, rT2, rW2) : 0n;
  return w + out;
}
function remEst() { const d = S.d; return t('lp_back', { x: num(d.bnbU ? d.bnbU(remOutBnb(remBps())) : 0n) }); }
function pageLp() {
  if (!S.account) return `<div class="h2">${t('lp_title')}</div>` + connectCard();
  const d = S.d; if (!S.ready) return `<div class="card center muted">${t('loading')}</div>`;
  const reg = d.m && d.m.registered;
  let h = `<div class="h2">${t('lp_title')}</div>
  <div class="row g8"><span class="tab ${S.lpTab === 'add' ? 'on' : ''}" data-act="lptab" data-v="add">${t('add')}</span><span class="tab ${S.lpTab === 'rem' ? 'on' : ''}" data-act="lptab" data-v="rem">${t('remove')}</span></div>`;
  if (!reg) h += `<div class="card"><div class="muted sm">${t('register_hint')}</div><button class="btn dark" data-act="register" style="margin-top:10px">${t('register_btn')}</button></div>`;
  if (S.lpTab === 'add') {
    h += `<div class="card"><div class="row g8"><span class="tab ${S.lpUseUsdt ? '' : 'on'}" data-act="lptoken" data-v="0">${t('with_bnb')}</span><span class="tab ${S.lpUseUsdt ? 'on' : ''}" data-act="lptoken" data-v="1">${t('with_usdt')}</span></div>
      <label class="muted sm" for="lpamt">${t('lp_amount')}</label>
      <div class="inp"><input id="lpamt" inputmode="decimal" placeholder="0" value="${esc(S.lpAmt)}"><span class="muted">${S.lpUseUsdt ? 'USDT' : 'BNB'}</span></div>
      <div class="xs muted">${S.lpUseUsdt ? t('balance', { x: num(d.usdtBal) }) : t('balance_bnb', { x: num(d.bnbBal, 4) })}</div>
      <div class="xs teal" id="lpest">${lpEstText()}</div>
      <div class="xs muted">${t('lp_add_note')}</div>
      <button class="btn gold big" data-act="lpadd" ${reg ? '' : 'disabled'}>${t('confirm_add')}</button></div>`;
  } else if (d.units > 0n) {
    h += `<div class="card"><label class="muted sm" for="lprem">${t('rem_amt')}</label>
      <div class="inp"><input id="lprem" inputmode="decimal" placeholder="0" value="${esc(S.lpRemU)}"><span class="muted">U</span><span class="tab sm-t" data-act="lpmax">MAX</span></div>
      <div class="xs muted">${t('rem_have', { x: num(d.lpVal) })}</div>
      <div class="row g8">${[25, 50, 75, 100].map((p) => `<span class="tab sm-t ${S.lpPct === p ? 'on' : ''}" data-act="lppct" data-v="${p}">${p}%</span>`).join('')}</div>
      <div class="xs warn" id="remwarn">${remWarn()}</div>
      <div class="xs teal" id="remest">${remEst()}</div>
      <div class="xs muted">${t('min_note')}</div>
      <button class="btn gold big" data-act="lprem">${t('confirm_remove')}</button></div>`;
  } else h += `<div class="card muted center">${t('no_lp')}</div>`;
  h += `<div class="card"><div class="h3">${t('my_lp')}</div>
    <div class="row"><span class="muted">${t('lp_in')}</span><span>${d.lpRec > 0n ? num(d.lpRec) + ' U' : '—'}</span></div>
    <div class="row"><span class="muted">${t('lp_now')}</span><span class="teal">${t('about')} ${num(d.lpVal)} U</span></div>
    <div class="row"><span class="muted">${t('lp_div2')}</span><span>${num(d.pLP, 5)} BNB</span></div>
    <button class="btn ${d.pLP > 0n ? 'gold' : 'dark'}" data-act="claimlp" ${d.pLP > 0n ? '' : 'disabled'}>${t('claim_lp')}</button></div>
    <div class="xs muted" style="line-height:1.7">${t('lp_note')}</div>`;
  h += histBlock('hs_lp', ['lp', 'lpclaim']);
  return h;
}
function pageTeam() {
  if (!S.account) return `<div class="h2">${t('team_title')}</div>` + connectCard();
  const d = S.d; if (!S.ready) return `<div class="card center muted">${t('loading')}</div>`;
  const tm = S.team;
  const have = d.refsNow % 3;
  const link = location.origin + location.pathname + '?ref=' + S.account;
  let h = `<div class="h2">${t('team_title')}</div>
    <div class="card"><div class="h3">${t('invite_link')}</div><div class="row g8"><div class="link">${esc(link)}</div><button class="btn dark sm-b" data-act="copy" data-v="${esc(link)}">${t('copy')}</button></div></div>
    <div class="card"><div class="muted sm">${t('my_sponsor')}</div><div class="h3">${d.sponsor && d.sponsor !== ZERO ? esc(short(d.sponsor)) : t('none')}</div></div>
    <div class="row g10"><div class="card flex1"><div class="muted sm">${t('direct_cnt')}</div><div class="big-n m">${tm && tm.direct ? tm.direct.length : '…'} <small>${t('people')}</small></div></div>
    <div class="card flex1"><div class="muted sm">${t('team_cnt')}</div><div class="big-n m">${tm && tm.direct ? tm.total + tm.direct.length : '…'} <small>${t('people')}</small></div></div></div>
    <div class="card"><div class="h3">${t('month_bonus')}</div><div class="muted sm" style="line-height:1.6">${t('bonus_rule')}</div>
    <div class="big-n m">${have} <small>${t('progress', { a: have, b: 3 - have }).replace(/^\d+ \/ 3/, '/ 3')}</small></div>${bar((have / 3) * 100, '#5EEAD4')}
    <div class="xs muted">${Math.floor(d.refsNow / 3)} share</div></div>`;
  if (tm && tm.err) h += `<div class="card muted center sm">${t('loading')}</div>`;
  else if (tm && tm.direct) {
    h += `<div class="card"><div class="h3">${t('direct_list', { n: tm.direct.length })}</div>${tm.direct.map((x) => `<div class="row"><span>${short(x.u)}</span><span class="${x.bought ? 'teal' : 'muted'} sm">${x.bought ? t('bought') : t('registered')}</span></div>`).join('')}</div>`;
  } else h += `<div class="card muted center sm">${t('loading')}</div>`;
  h += histBlock('hs_ref', ['ref']);
  return h;
}
function rulesVisual() { try { return window.RULESX ? window.RULESX.html(S.lang) : ''; } catch (e) { return ''; } }
const RXD_DETAIL = { zh: '详细条款', tw: '詳細條款', en: 'Full terms', ms: 'Terma penuh', hi: 'पूरी शर्तें', vi: 'Điều khoản chi tiết', th: 'เงื่อนไขทั้งหมด', ja: '詳細な規約', ko: '상세 약관', id: 'Ketentuan lengkap' };
function rxd(k) { return RXD_DETAIL[S.lang] || RXD_DETAIL.en; }
function pageRules() {
  const b = (h, p) => `<div class="card"><div class="h3">${t(h)}</div><div class="muted sm" style="line-height:1.7">${t(p)}</div></div>`;
  return `<div class="h2">${t('rules_title')}</div>${rulesVisual()}<div class="h3" style="margin-top:6px">${rxd('tit_detail')}</div>${b('r1h', PROMO ? 'r1o' : 'r1s')}${b('r2h', PROMO ? 'r2o' : 'r2s')}${PROMO ? b('r3h', 'r3') : ''}${b('r6h', 'r6')}${b('r7h', 'r7')}${b('r4h', 'r4')}<div class="xs muted" style="line-height:1.7">${t('r5')}</div><div class="xs muted center" style="text-align:center">${BRAND} DApp ${VERSION}</div>`;
}
const VERSION = 'v1';
const HI = {
  ledger: new ethers.Interface(['event Registered(address indexed user,address indexed sponsor)', 'event Invested(address indexed user,uint32 round,uint256 amount,uint256 totalInvested)']),
  entry: new ethers.Interface(['event Bought(address indexed member,address indexed sponsor,uint256 valueU,bool inBnb,address order,uint256 lockedToken,uint256 sponsorPaidU,uint256 toBonusU)', 'event Reinvested(address indexed member,uint256 amount)', 'event ReinvestAdded(address indexed member,uint256 amount)']),
  order: new ethers.Interface(['event Bought(uint256 daysCovered,uint256 usdtSpent,uint256 tokenGot,bool burned)', 'event Sold(uint256 tokenSold,uint256 wbnbGot,uint256 paidToMember,uint256 toReinvest)', 'event Settled(uint256 tokenBurned)']),
  lpm: new ethers.Interface(['event LiquidityAdded(address indexed member,uint256 wbnbIn,uint256 units)', 'event LiquidityRemoved(address indexed member,uint256 units,uint256 bnbOut)']),
  nodes: new ethers.Interface(['event NodeBought(address indexed buyer,uint256 count,uint256 paid)']),
  dist: new ethers.Interface(['event Claimed(uint8 indexed book,address indexed user,uint256 paid,uint256 toPlatform)']),
  bonus: new ethers.Interface(['event Claimed(uint256 indexed month,address indexed member,uint256 paid,uint256 toPlatform)']),
  lock: new ethers.Interface(['event Locked(address indexed user,uint256 indexed id,uint256 amount,uint64 unlockAt)', 'event Sold(address indexed user,uint256 indexed id,uint256 amount,uint256 wbnbGot,bool toUsdt)']),
};
const pad = (a) => ethers.zeroPadValue(a, 32);
async function histBps(head) { // 每秒多少个区块（测试网和主网不一样）
  try { const a = await rp.getBlock(head - 20000), b = await rp.getBlock(head); const dt = b.timestamp - a.timestamp; if (dt > 0) return 20000 / dt; } catch (e) {}
  return 1 / 3;
}
async function histOlder() {
  if (S.histLoading) return;
  const key = PFX + 'hist4_' + CHAIN_ID + '_' + A.ledger + '_' + S.account;
  S.histOlderBusy = true; render();
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (c && c.first != null && c.first > NET.startBlock) {
      const head = await rp.getBlockNumber(), bps = await histBps(head);
      c.pendingFirst = Math.max(NET.startBlock, c.first - Math.round(10 * 86400 * bps));
      localStorage.setItem(key, JSON.stringify(c));
    }
  } catch (e) {}
  S.histOlderBusy = false; S.hist = null; S.histPct = 0; await loadHistory(false, true);
}
const histOlderBtn = () => { const zh = S.lang === 'zh' || S.lang === 'tw'; const c = S.histMore; return `<div class="xs muted center" style="text-align:center;margin-top:6px">${zh ? '默认显示最近 10 天' : 'Showing the last 10 days'}</div><div class="center" style="text-align:center"><span class="tab sm-t" data-act="histolder">${zh ? '查看更早 10 天' : 'Load 10 earlier days'}</span></div>`; };
async function histChunk(f, to, me, orders) {
  const mt = pad(me), ev = (i, n) => i.getEvent(n).topicHash;
      const rows = [];
      const q = (address, topics, iface, kind) => rp.getLogs({ address, topics, fromBlock: f, toBlock: to }).then((ls) => ls.forEach((l) => { try { const p = iface.parseLog(l); rows.push({ b: l.blockNumber, i: l.index, tx: l.transactionHash, tk: l.address, k: kind + ':' + p.name, a: p.args.map((x) => (typeof x === 'bigint' ? x.toString() : String(x))) }); } catch (e) {} }));
      const jobsQ = [
        q(A.ledger, [ev(HI.ledger, 'Registered'), mt], HI.ledger, 'ledger'),
        q(A.ledger, [ev(HI.ledger, 'Invested'), mt], HI.ledger, 'ledger'),
        q(A.entry, [ev(HI.entry, 'Bought'), null, mt], HI.entry, 'entryRef'),
        q(A.entry, [ev(HI.entry, 'Reinvested'), mt], HI.entry, 'entryRef'),
        q(A.entry, [ev(HI.entry, 'ReinvestAdded'), mt], HI.entry, 'entryRef'),
        q(A.lpm, [[ev(HI.lpm, 'LiquidityAdded'), ev(HI.lpm, 'LiquidityRemoved')], mt], HI.lpm, 'lpm'),
        q(A.nodes, [ev(HI.nodes, 'NodeBought'), mt], HI.nodes, 'nodes'),
        q(A.dist, [ev(HI.dist, 'Claimed'), null, mt], HI.dist, 'dist'),
        q(A.lock, [[ev(HI.lock, 'Locked'), ev(HI.lock, 'Sold')], mt], HI.lock, 'lock'),
      ];
      if (PROMO) jobsQ.push(q(A.bonus, [ev(HI.bonus, 'Claimed'), null, mt], HI.bonus, 'bonus'));
      if (orders.length) jobsQ.push(q(orders, [[ev(HI.order, 'Bought'), ev(HI.order, 'Sold'), ev(HI.order, 'Settled')]], HI.order, 'order'));
      await Promise.all(jobsQ);
      return rows;
}

async function loadHistory(force, older) {
  if (!configured || !S.account) return;
  S.histLoading = true; render();
  const me = S.account, key = PFX + 'hist4_' + CHAIN_ID + '_' + A.ledger + '_' + me;
  let cache = null, old = null;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.rows && c.first != null) { old = c; if (!force) cache = c; } } catch (e) {}
  try {
    const head = await rp.getBlockNumber(), STEP = 9000, orders = (S.d.orders || []).map((o) => o.addr);
    const mt = pad(me);
    const cutoff = Math.max(NET.startBlock, head - Math.round(10 * 86400 * (await histBps(head))));
    if (!cache) { // 第一次，或点了 Refresh 找回：从最近 10 天重新找一轮，已经记下的不会丢
      cache = { first: old ? Math.min(old.first, cutoff) : cutoff, last: cutoff - 1, rows: old ? old.rows : [], ordLast: null };
      if (old && old.older) cache.older = true;
    }
    try { if (await histFileApply(cache, me)) { try { localStorage.setItem(key, JSON.stringify(cache)); } catch (e) {} await histShow(cache); render(); } } catch (e) {}
    const jobs = [];
    for (let f = cache.last + 1; f <= head; f += STEP) jobs.push([f, Math.min(head, f + STEP - 1)]);
    const doChunk = ([f, to]) => histChunk(f, to, me, orders);
    // 更早的 10 天（用户点了「查看更早」）
    if (cache.pendingFirst != null && cache.pendingFirst < cache.first) {
      const oj = []; for (let f = cache.pendingFirst; f < cache.first; f += STEP) oj.push([f, Math.min(cache.first - 1, f + STEP - 1)]);
      let okAll = true;
      for (let j = 0; j < oj.length && okAll; j += 3) {
        const part = oj.slice(j, j + 3);
        const res = await Promise.all(part.map(async (job) => { for (let k = 0; k < 4; k++) { try { return await doChunk(job); } catch (e) { await sleep(800 * (k + 1)); } } return null; }));
        if (res.some((x) => x === null)) { okAll = false; break; }
        res.forEach((x) => { cache.rows = cache.rows.concat(x); });
        S.histPct = Math.round(((j + 3) / oj.length) * 100); try { render(); } catch (e) {}
      }
      if (okAll) { cache.first = cache.pendingFirst; delete cache.pendingFirst; cache.older = true; }
    }
    // 一小段一小段查，失败自动重试；每查完一段就记住进度，下次接着查，不会从头再来
    let failed = false;
    for (let j = 0; j < jobs.length && !failed; j += 3) {
      const part = jobs.slice(j, j + 3);
      const res = await Promise.all(part.map(async (job) => {
        for (let k = 0; k < 4; k++) { try { return await doChunk(job); } catch (e) { await sleep(800 * (k + 1)); } }
        return null;
      }));
      for (let x = 0; x < part.length; x++) {
        if (res[x] === null) { failed = true; break; }
        cache.rows = cache.rows.concat(res[x]); cache.last = part[x][1];
      }
      if (!failed && jobs.length > 6) { S.histPct = Math.round(((j + 3) / jobs.length) * 100); if (S.tab === 'home' || true) { try { render(); } catch (e) {} } }
    }
    if (!failed) { cache.last = head; cache.ordLast = head; }
    const seen = new Set(); cache.rows = cache.rows.filter((r) => { const k = r.tx + ':' + r.i; if (seen.has(k)) return false; seen.add(k); return true; });
    cache.rows.sort((x, y) => y.b - x.b || y.i - x.i);
    try { localStorage.setItem(key, JSON.stringify(cache)); } catch (e) {}
    // 时间
    const tsKey = PFX + 'ts_' + CHAIN_ID; let tsMap = {}; try { tsMap = JSON.parse(localStorage.getItem(tsKey) || '{}'); } catch (e) {}
    const need = [...new Set(cache.rows.slice(0, 200).map((r) => r.b))].filter((b) => !tsMap[b]);
    await Promise.all(need.map(async (b) => { const bl = await safe(rp.getBlock(b), null); if (bl) tsMap[b] = bl.timestamp; }));
    try { localStorage.setItem(tsKey, JSON.stringify(tsMap)); } catch (e) {}
    S.hist = { rows: cache.rows, ts: tsMap };
  } catch (e) { S.hist = S.hist || { rows: [], ts: {}, err: true }; }
  S.histLoading = false; render();
}
// ---- 本地记录：打开页面直接显示，不去扫链。只补「我刚做的交易」和「机器人替我买的」
function histCacheGet() { try { const c = JSON.parse(localStorage.getItem(PFX + 'hist4_' + CHAIN_ID + '_' + A.ledger + '_' + S.account) || 'null'); if (c && c.rows && c.first != null) return c; } catch (e) {} return null; }
async function histShow(cache) {
  const tsKey = PFX + 'ts_' + CHAIN_ID; let tsMap = {}; try { tsMap = JSON.parse(localStorage.getItem(tsKey) || '{}'); } catch (e) {}
  const need = [...new Set(cache.rows.slice(0, 200).map((r) => r.b))].filter((b) => !tsMap[b]);
  await Promise.all(need.map(async (b) => { const bl = await safe(rp.getBlock(b), null); if (bl) tsMap[b] = bl.timestamp; }));
  try { localStorage.setItem(tsKey, JSON.stringify(tsMap)); } catch (e) {}
  S.hist = { rows: cache.rows, ts: tsMap };
}
// ---- 历史记录文件：同步程序把每个人的操作日志整理成 hist.json（免费节点不给翻旧日志）
let HF = { d: null, t: 0, p: null };
async function histFileGet() {
  if (HF.d && Date.now() - HF.t < 300000) return HF.d;
  if (HF.p) return HF.p;
  HF.p = (async () => {
    const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
    const urls = (cfg.dataBase ? [cfg.dataBase + 'hist.json'] : []).concat(['hist.json']);
    let best = null;
    for (const u of urls) {
      try {
        const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) continue;
        const f = await r.json();
        if (!f || f.v !== 1 || Number(f.chain) !== CHAIN_ID || !Array.isArray(f.ev) || !Array.isArray(f.keys)) continue;
        if (String(f.ledger || '').toLowerCase() !== String(A.ledger).toLowerCase()) continue;
        if (!best || f.ev.length > best.ev.length) best = f;
      } catch (e) {}
    }
    if (best) { HF.d = best; HF.t = Date.now(); }
    HF.p = null; return best;
  })();
  return HF.p;
}
// 返回 true 表示合并进了新记录
async function histFileApply(cache, me) {
  const f = await histFileGet(); if (!f) return false;
  const kinds = { ledger: [HI.ledger, 1, 'ledger'], entry: [HI.entry, 1, 'entryRef'], lpm: [HI.lpm, 1, 'lpm'], nodes: [HI.nodes, 1, 'nodes'], dist: [HI.dist, 2, 'dist'], lock: [HI.lock, 1, 'lock'], bonus: [HI.bonus, 2, 'bonus'] };
  const mine = pad(me).toLowerCase(), rows = [];
  for (const e of f.ev) {
    try {
      const [b, i, tx, ai, topics, data] = e, key = f.keys[ai]; const kd = kinds[key[0]]; if (!kd) continue;
      const iface = kd[0], tp = topics.map((x) => x.toLowerCase());
      let ui = kd[1];
      if (key[0] === 'entry' && tp[0] === HI.entry.getEvent('Bought').topicHash.toLowerCase()) ui = 2;
      if (tp[ui] !== mine) continue;
      if (key[0] === 'bonus' && !PROMO) continue;
      const p = iface.parseLog({ topics, data }); if (!p) continue;
      rows.push({ b, i, tx, tk: ethers.getAddress(key[1]), k: kd[2] + ':' + p.name, a: p.args.map((x) => (typeof x === 'bigint' ? x.toString() : String(x))) });
    } catch (err) {}
  }
  try { const orow = await ordFileRows(); if (orow.length) rows.push(...orow); } catch (e) {}
  if (!rows.length) return false;
  const n0 = cache.rows.length; histMerge(cache, rows);
  return cache.rows.length !== n0;
}
// 订单记录文件：机器人每天买币、卖出、出局销毁
let OF = { d: null, t: 0, p: null };
async function ordFileGet() {
  if (OF.d && Date.now() - OF.t < 300000) return OF.d;
  if (OF.p) return OF.p;
  OF.p = (async () => {
    const cfg = (typeof window !== 'undefined' && window.APP_CONFIG) || {};
    const urls = (cfg.dataBase ? [cfg.dataBase + 'orders.json'] : []).concat(['orders.json']);
    let best = null;
    for (const u of urls) {
      try {
        const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) continue;
        const f = await r.json();
        if (!f || f.v !== 1 || Number(f.chain) !== CHAIN_ID || !Array.isArray(f.ev) || !Array.isArray(f.orders)) continue;
        if (!A.factory || String(f.factory || '').toLowerCase() !== String(A.factory).toLowerCase()) continue;
        if (!best || f.ev.length > best.ev.length) best = f;
      } catch (e) {}
    }
    if (best) { OF.d = best; OF.t = Date.now(); }
    OF.p = null; return best;
  })();
  return OF.p;
}
async function ordFileRows() {
  const mine = new Set((S.d.orders || []).map((o) => lc(o.addr))); if (!mine.size) return [];
  const f = await ordFileGet(); if (!f) return [];
  const names = ['Bought', 'Sold', 'Settled'], out = [];
  for (const e of f.orders ? f.ev : []) {
    const ad = f.orders[e[3]]; if (!ad || !mine.has(lc(ad))) continue;
    const nm = names[e[4]], w = e.slice(5).map((x) => String(x));
    const a = nm === 'Bought' ? [w[0], w[1], w[2], w[3] === '1' || w[3] === 'true' ? 'true' : 'false'] : w;
    out.push({ b: e[0], i: e[1], tx: e[2], tk: ethers.getAddress(ad), k: 'order:' + nm, a });
  }
  return out;
}
function histMerge(cache, rows) {
  const seen = new Set(); cache.rows = cache.rows.concat(rows).filter((r) => { const k = r.tx + ':' + r.i; if (seen.has(k)) return false; seen.add(k); return true; });
  cache.rows.sort((x, y) => y.b - x.b || y.i - x.i);
}
let histBusy = false;
async function histApplyNew() {
  if (histBusy || !configured || !S.account || S.histLoading) return;
  const cache = histCacheGet(); if (!cache) return;
  histBusy = true;
  try {
    let changed = false;
    const me = S.account, orders = (S.d.orders || []).map((o) => o.addr);
    S.histPend = S.histPend || [];
    const pend = S.histPend.splice(0);
    for (const bn of pend) { try { histMerge(cache, await histChunk(bn, bn, me, orders)); changed = true; } catch (e) { S.histPend.push(bn); } }
    // 机器人每天替我买的：只有「订单已买天数」比记录多的时候，才去查这几张订单（不是每次都查）
    const known = {}; cache.rows.forEach((r) => { if (r.k === 'order:Bought') known[lc(r.tk)] = (known[lc(r.tk)] || 0) + 1; });
    const behind = (S.d.orders || []).filter((o) => (known[lc(o.addr)] || 0) < o.days);
    if (behind.length) {
      const head = await rp.getBlockNumber(); let f = cache.ordLast != null ? cache.ordLast + 1 : Math.max(NET.startBlock, cache.first), ok = true;
      const topics = [[HI.order.getEvent('Bought').topicHash, HI.order.getEvent('Sold').topicHash, HI.order.getEvent('Settled').topicHash]];
      for (; f <= head && ok; f += 9000) {
        const to = Math.min(head, f + 8999);
        try {
          const ls = await rp.getLogs({ address: behind.map((o) => o.addr), topics, fromBlock: f, toBlock: to });
          const rows = []; ls.forEach((l) => { try { const p = HI.order.parseLog(l); rows.push({ b: l.blockNumber, i: l.index, tx: l.transactionHash, tk: l.address, k: 'order:' + p.name, a: p.args.map((x) => (typeof x === 'bigint' ? x.toString() : String(x))) }); } catch (e) {} });
          histMerge(cache, rows); changed = true; cache.ordLast = to;
        } catch (e) { ok = false; }
      }
    }
    if (changed) { try { localStorage.setItem(PFX + 'hist4_' + CHAIN_ID + '_' + A.ledger + '_' + me, JSON.stringify(cache)); } catch (e) {} await histShow(cache); render(); }
  } catch (e) {} finally { histBusy = false; }
}


function histText(r) {
  const [kind, name] = r.k.split(':'), a = r.a, n = (i, dp) => num(BigInt(a[i]), dp);
  if (kind === 'ledger' && name === 'Registered') return t('h_register');
  if (kind === 'ledger') return t('h_invest', { a: n(2) });
  if (kind === 'entryRef') {
    if (name === 'Bought') return BigInt(a[6]) > 0n ? t('h_reward', { a: n(6) }) : null;
    if (name === 'Reinvested') return '− ' + t('h_reinv', { a: n(1) });
    return '+ ' + t('h_reinvadd', { a: n(1) });
  }
  if (kind === 'lpm' && name === 'LiquidityAdded') return '+ ' + t('h_lp_add', { a: n(1, 4) });
  if (kind === 'lpm') return '− ' + t('h_lp_rm', { a: n(2, 4) });
  if (kind === 'nodes') return t('h_node', { a: a[1], b: n(2) });
  if (kind === 'dist') return t('h_claim' + a[0], { a: n(2, a[0] === '2' ? 0 : 5) });
  if (kind === 'bonus') return t('h_bonus', { a: n(2) });
  if (kind === 'lock') return name === 'Locked' ? t('h_locked', { a: n(2, 0) }) : t('h_lock_sold', { a: n(2, 0), b: n(3, 5) });
  if (kind === 'order' && name === 'Bought') return a[3] === 'true' ? '− ' + t('h_burn_daily', { a: n(1, 3), b: n(2, 0) }) : t('h_daily', { a: n(1, 3), b: n(2, 0) });
  if (kind === 'order' && name === 'Sold') return t('h_sold', { a: n(0, 0), b: n(1, 5) });
  if (kind === 'order') return '− ' + t('h_settled', { a: n(0, 0) });
  return null;
}
// ---- 历史记录页（和 Bullish 一样：分类按钮 + 点进去看详情）
const HG_ORDER = ['buy', 'sell', 'reinv', 'lock', 'lp', 'node', 'div', 'team', 'reg', 'market', 'flow'];
function hGroup(r) {
  if (r.k.startsWith('tr:')) return 'flow';
  const c = histCat(r);
  if (c === 'buy' || c === 'daily') return 'buy';
  if (c === 'sell') return 'sell';
  if (c === 'reinv' || c === 'reinvadd') return 'reinv';
  if (c === 'lock') return 'lock';
  if (c === 'lp') return 'lp';
  if (c === 'node') return 'node';
  if (c === 'lpclaim' || c === 'holdclaim' || c === 'nodeclaim') return 'div';
  if (c === 'ref' || c === 'bonus') return 'team';
  if (c === 'reg') return 'reg';
  if (c === 'market') return 'market';
  return '';
}
function hRows() {
  const h = S.hist; if (!h) return [];
  const f = S.hf || 'all', days = +(S.hp || 0), q = (S.hq || '').trim().toLowerCase(), now = Date.now() / 1000;
  const out = [];
  h.rows.forEach((r, i) => {
    const g = hGroup(r); if (!g) return;
    if (f === 'all' ? g === 'flow' : g !== f) return;
    const tx = histText(r); if (!tx) return;
    const ts = h.ts[r.b] || 0;
    if (days > 0 && (!ts || now - ts > days * 86400)) return;
    if (q && !(tx.toLowerCase().includes(q) || (hLabel(g)).toLowerCase().includes(q))) return;
    out.push({ r, tx, g, ts, i });
  });
  return out;
}
function hLabel(g) { return t('hg_' + g); }
function hTime(ts, b) { return ts ? new Date(ts * 1000).toLocaleString(LOCALES[S.lang] || 'en-US') : '#' + b; }
function histEntry() {
  return `<div class="card"><button class="btn dark big" data-act="go" data-p="hist">${t('hist_entry')}</button></div>`;
}
function pageHist() {
  if (!S.account) return `<div class="h2">${t('hist_title')}</div>` + connectCard();
  const h = S.hist;
  const present = {}; if (h) h.rows.forEach((r) => { const g = hGroup(r); if (g && histText(r)) present[g] = true; });
  const chips = ['all'].concat(HG_ORDER.filter((g) => present[g]));
  const f = S.hf || 'all', rows = hRows(), lim = S.hn || 20;
  const row = (x) => `<div class="hrow" data-act="hdetail" data-v="${x.i}" style="cursor:pointer"><span style="flex:1"><div class="xs teal">${esc(hLabel(x.g))}</div>${esc(x.tx)}<div class="xs muted">${hTime(x.ts, x.r.b)}</div></span><span class="muted">›</span></div>`;
  return `<div class="row"><div class="h2">${t('hist_title')}</div><span class="tab sm-t" data-act="histrefresh">${t('h_refresh')}</span></div>
    <div class="card"><div class="row g8" style="flex-wrap:wrap;gap:8px">${chips.map((g) => `<span class="tab sm-t ${f === g ? 'on' : ''}" data-act="hgrp" data-v="${g}">${g === 'all' ? t('hist_all') : hLabel(g)}</span>`).join('')}</div>
    <div class="row g8" style="gap:8px;margin-top:10px">${[['0', 'hist_p0'], ['1', 'hist_p1'], ['7', 'hist_p7']].map(([v, k]) => `<span class="tab sm-t ${String(S.hp || 0) === v ? 'on' : ''}" data-act="hper" data-v="${v}">${t(k)}</span>`).join('')}</div>
    <div class="inp" style="margin-top:10px"><input id="hq" type="search" placeholder="${esc(t('hist_search'))}" value="${esc(S.hq || '')}" style="font-size:15px"></div></div>
    <div class="card">${S.histLoading && !rows.length ? `<div class="muted center sm">${t('loading')}</div>` : rows.length ? rows.slice(0, lim).map(row).join('') : `<div class="muted center sm">${t('no_history')}</div>`}
    ${rows.length > lim ? `<div class="center" style="text-align:center;margin-top:8px"><span class="tab sm-t" data-act="hmore2">${t('hist_more')}</span></div>` : ''}${histOlderBtn()}</div>`;
}
function histDetailHtml() {
  const x = S.hd; if (!x) return '';
  const tx = r2tx(x);
  return `<div class="modal" data-act="hbg"><div class="sheet" style="text-align:left"><div class="row"><div class="h3">${t('hist_detail')}</div></div>
    <div class="row sm"><span class="muted">${t('hist_type')}</span><span>${esc(hLabel(x.g))}</span></div>
    <div class="sm" style="line-height:1.5;word-break:break-word">${esc(x.tx)}</div>
    <div class="row sm"><span class="muted">${t('hist_time')}</span><span>${hTime(x.ts, x.r.b)}</span></div>
    <div class="row sm"><span class="muted">${t('hist_hash')}</span><span class="xs" style="word-break:break-all;text-align:right;max-width:70%">${esc(tx)}</span></div>
    <button class="btn dark" data-act="copy" data-v="${esc(tx)}">${t('hist_copy')}</button>
    <a class="btn gold" target="_blank" rel="noopener" href="${NET.explorer}/tx/${esc(tx)}" style="text-align:center;text-decoration:none">${t('hist_scan')}</a>
    <button class="btn dark" data-act="hclose">${t('hist_close')}</button></div></div>`;
}
function r2tx(x) { return x.r.tx || ''; }
document.addEventListener('input', (ev) => {
  if (ev.target && ev.target.id === 'hq') { S.hq = ev.target.value; S.hn = 20; render(); }
});

function bonusModalHtml() {
  const b = S.bonusModal; if (!b) return '';
  return `<div class="modal"><div class="sheet"><div class="h3">${t('bonus_title')}</div>
    <div class="big-n">${num(b.amount)} <small>USDT</small></div><div class="muted sm">${t('bonus_detail', { s: b.shares })}</div>
    <button class="btn gold big" data-act="bonusclaim" data-m="${b.month}">${t('claim')}</button><button class="btn dark" data-act="bonuslater" style="margin-top:8px">${t('later')}</button></div></div>`;
}

// ===================================================================== 订单 / 锁币：首页摘要 + 详情页
const XT3 = {"zh": {"detail_label": "详情", "pill_orders": "{n} 笔", "pill_lock": "{n} 笔 · {r} 可卖", "lk_n": "第 {n} 笔", "lk_ready": "已到期，可卖", "lk_left": "还有 {d} 天", "lk_sold": "已卖出", "lk_bought": "买入 {d}", "lk_sel": "已选 {n} 份，共 {a}", "lk_sel_all": "勾选全部已到期的", "lk_sell_sel": "卖出所选", "lk_title": "锁币详情", "ord_title": "订单详情", "lk_note": "每次买入的 1% 单独一份，各自满 1 年才能卖。勾选已到期的，按“卖出所选”，每一份要在钱包确认一次。", "lk_close": "关闭", "lk_range": "到期时间", "lk_all": "全部卖出", "lk_hint": "只卖已到期的，没到期的继续留着", "sell1": "卖出", "sell_one": "卖出订单 #{n}", "lk_total": "总锁币", "lk_title2": "锁币详情"}, "tw": {"detail_label": "詳情", "pill_orders": "{n} 筆", "pill_lock": "{n} 筆 · {r} 可賣", "lk_n": "第 {n} 筆", "lk_ready": "已到期，可賣", "lk_left": "還有 {d} 天", "lk_sold": "已賣出", "lk_bought": "買入 {d}", "lk_sel": "已選 {n} 份，共 {a}", "lk_sel_all": "勾選全部已到期的", "lk_sell_sel": "賣出所選", "lk_title": "鎖幣詳情", "ord_title": "訂單詳情", "lk_note": "每次買入的 1% 單獨一份，各自滿 1 年才能賣。勾選已到期的，按「賣出所選」，每一份要在錢包確認一次。", "lk_close": "關閉", "lk_range": "到期時間", "lk_all": "全部賣出", "lk_hint": "只賣已到期的，沒到期的繼續留著", "sell1": "賣出", "sell_one": "賣出訂單 #{n}", "lk_total": "總鎖幣", "lk_title2": "鎖幣詳情"}, "en": {"detail_label": "Details", "pill_orders": "{n} orders", "pill_lock": "{n} items · {r} ready", "lk_n": "#{n}", "lk_ready": "Ready to sell", "lk_left": "{d} days left", "lk_sold": "Sold", "lk_bought": "Bought {d}", "lk_sel": "{n} selected, {a} total", "lk_sel_all": "Select all ready", "lk_sell_sel": "Sell selected", "lk_title": "Locked coins", "ord_title": "Orders", "lk_note": "1% of each purchase is its own item and unlocks after its own 1 year. Tick the ready ones and press Sell selected; each item needs one wallet confirmation.", "lk_close": "Close", "lk_range": "Unlock dates", "lk_all": "Sell all", "lk_hint": "Only ready ones are sold; the rest stay locked", "sell1": "Sell", "sell_one": "Sell order #{n}", "lk_total": "Total locked", "lk_title2": "Locked coins"}, "ms": {"detail_label": "Butiran", "pill_orders": "{n} pesanan", "pill_lock": "{n} item · {r} sedia", "lk_n": "No. {n}", "lk_ready": "Tamat, boleh dijual", "lk_left": "{d} hari lagi", "lk_sold": "Dijual", "lk_bought": "Dibeli {d}", "lk_sel": "{n} dipilih, jumlah {a}", "lk_sel_all": "Pilih semua yang sedia", "lk_sell_sel": "Jual yang dipilih", "lk_title": "Syiling terkunci", "ord_title": "Pesanan", "lk_note": "1% daripada setiap pembelian ialah satu item sendiri, dibuka selepas 1 tahun masing-masing. Tanda yang sedia dan tekan Jual yang dipilih; setiap item perlu satu pengesahan dompet.", "lk_close": "Tutup", "lk_range": "Tarikh dibuka", "lk_all": "Jual semua", "lk_hint": "Hanya yang sedia dijual; selebihnya kekal terkunci", "sell1": "Jual", "sell_one": "Jual pesanan #{n}", "lk_total": "Jumlah terkunci", "lk_title2": "Syiling terkunci"}, "hi": {"detail_label": "विवरण", "pill_orders": "{n} ऑर्डर", "pill_lock": "{n} · {r} तैयार", "lk_n": "#{n}", "lk_ready": "तैयार, बेच सकते हैं", "lk_left": "{d} दिन बाकी", "lk_sold": "बिक गया", "lk_bought": "खरीद {d}", "lk_sel": "{n} चुने, कुल {a}", "lk_sel_all": "सभी तैयार चुनें", "lk_sell_sel": "चुने हुए बेचें", "lk_title": "लॉक सिक्के", "ord_title": "ऑर्डर", "lk_note": "हर खरीद का 1% अलग आइटम है और अपने 1 साल बाद खुलता है। तैयार वाले चुनें और \"चुने हुए बेचें\" दबाएँ; हर आइटम पर वॉलेट में एक पुष्टि चाहिए।", "lk_close": "बंद करें", "lk_range": "खुलने की तारीख़", "lk_all": "सब बेचें", "lk_hint": "सिर्फ़ तैयार वाले बिकते हैं; बाकी लॉक रहते हैं", "sell1": "बेचें", "sell_one": "ऑर्डर #{n} बेचें", "lk_total": "कुल लॉक", "lk_title2": "लॉक सिक्के"}, "vi": {"detail_label": "Chi tiết", "pill_orders": "{n} đơn", "pill_lock": "{n} lần · {r} bán được", "lk_n": "Lần {n}", "lk_ready": "Đã đến hạn, bán được", "lk_left": "Còn {d} ngày", "lk_sold": "Đã bán", "lk_bought": "Mua {d}", "lk_sel": "Đã chọn {n}, tổng {a}", "lk_sel_all": "Chọn tất cả đã đến hạn", "lk_sell_sel": "Bán mục đã chọn", "lk_title": "Coin đã khóa", "ord_title": "Các đơn", "lk_note": "1% của mỗi lần mua là một mục riêng, mở khóa sau 1 năm của riêng nó. Chọn các mục đã đến hạn rồi bấm Bán mục đã chọn; mỗi mục cần một lần xác nhận trong ví.", "lk_close": "Đóng", "lk_range": "Ngày mở khóa", "lk_all": "Bán tất cả", "lk_hint": "Chỉ bán mục đã đến hạn; phần còn lại vẫn khóa", "sell1": "Bán", "sell_one": "Bán đơn #{n}", "lk_total": "Tổng đã khóa", "lk_title2": "Coin đã khóa"}, "th": {"detail_label": "รายละเอียด", "pill_orders": "{n} ออเดอร์", "pill_lock": "{n} ครั้ง · {r} ขายได้", "lk_n": "ครั้งที่ {n}", "lk_ready": "ครบกำหนด ขายได้", "lk_left": "อีก {d} วัน", "lk_sold": "ขายแล้ว", "lk_bought": "ซื้อ {d}", "lk_sel": "เลือก {n} รายการ รวม {a}", "lk_sel_all": "เลือกทั้งหมดที่ครบกำหนด", "lk_sell_sel": "ขายที่เลือก", "lk_title": "เหรียญที่ล็อก", "ord_title": "ออเดอร์", "lk_note": "1% ของการซื้อแต่ละครั้งเป็นรายการแยก ปลดล็อกเมื่อครบ 1 ปีของแต่ละรายการ เลือกรายการที่ครบกำหนดแล้วกดขายที่เลือก แต่ละรายการต้องยืนยันในกระเป๋าหนึ่งครั้ง", "lk_close": "ปิด", "lk_range": "วันปลดล็อก", "lk_all": "ขายทั้งหมด", "lk_hint": "ขายเฉพาะที่ครบกำหนด ที่เหลือยังล็อกอยู่", "sell1": "ขาย", "sell_one": "ขายออเดอร์ #{n}", "lk_total": "รวมที่ล็อก", "lk_title2": "เหรียญที่ล็อก"}, "ja": {"detail_label": "詳細", "pill_orders": "{n}件", "pill_lock": "{n}件・{r}件売却可", "lk_n": "第{n}回", "lk_ready": "期限到来・売却可", "lk_left": "あと{d}日", "lk_sold": "売却済み", "lk_bought": "購入 {d}", "lk_sel": "{n}件選択、合計 {a}", "lk_sel_all": "売却可を全て選択", "lk_sell_sel": "選択分を売却", "lk_title": "ロックコイン詳細", "ord_title": "注文詳細", "lk_note": "各購入の1%は個別の項目で、それぞれ1年後に解除されます。売却可の項目を選んで「選択分を売却」を押してください。項目ごとにウォレットで1回承認が必要です。", "lk_close": "閉じる", "lk_range": "解除日", "lk_all": "すべて売却", "lk_hint": "売却可のみ売却し、残りはロックのまま", "sell1": "売却", "sell_one": "注文 #{n} を売却", "lk_total": "ロック合計", "lk_title2": "ロックコイン詳細"}, "ko": {"detail_label": "상세", "pill_orders": "{n}건", "pill_lock": "{n}건 · {r}건 매도 가능", "lk_n": "{n}번째", "lk_ready": "만기, 매도 가능", "lk_left": "{d}일 남음", "lk_sold": "매도 완료", "lk_bought": "매수 {d}", "lk_sel": "{n}건 선택, 합계 {a}", "lk_sel_all": "매도 가능 전체 선택", "lk_sell_sel": "선택 항목 매도", "lk_title": "잠금 코인 상세", "ord_title": "주문 상세", "lk_note": "매수할 때마다 1%는 별도 항목이며 각각 1년 후 해제됩니다. 매도 가능한 항목을 선택하고 \"선택 항목 매도\"를 누르세요. 항목마다 지갑 승인이 한 번 필요합니다.", "lk_close": "닫기", "lk_range": "해제일", "lk_all": "전체 매도", "lk_hint": "매도 가능한 것만 매도되고 나머지는 잠금 유지", "sell1": "매도", "sell_one": "주문 #{n} 매도", "lk_total": "총 잠금", "lk_title2": "잠금 코인 상세"}, "id": {"detail_label": "Detail", "pill_orders": "{n} order", "pill_lock": "{n} item · {r} siap", "lk_n": "Ke-{n}", "lk_ready": "Jatuh tempo, bisa dijual", "lk_left": "{d} hari lagi", "lk_sold": "Terjual", "lk_bought": "Dibeli {d}", "lk_sel": "{n} dipilih, total {a}", "lk_sel_all": "Pilih semua yang siap", "lk_sell_sel": "Jual yang dipilih", "lk_title": "Koin terkunci", "ord_title": "Order", "lk_note": "1% dari setiap pembelian adalah item tersendiri dan terbuka setelah 1 tahun masing-masing. Centang yang siap lalu tekan Jual yang dipilih; setiap item perlu satu konfirmasi dompet.", "lk_close": "Tutup", "lk_range": "Tanggal terbuka", "lk_all": "Jual semua", "lk_hint": "Hanya yang siap dijual; sisanya tetap terkunci", "sell1": "Jual", "sell_one": "Jual order #{n}", "lk_total": "Total terkunci", "lk_title2": "Koin terkunci"}};
try { Object.keys(XT3).forEach((l) => { window.I18N[l] = Object.assign(window.I18N[l] || {}, XT3[l]); }); } catch (e) {}
(function () { const st = document.createElement('style'); st.textContent = `
.cnt-pill{display:inline-flex;align-items:center;padding:2px 10px;border-radius:999px;border:1px solid var(--bd);background:rgba(255,255,255,.05);color:var(--teal);font-size:12.5px;white-space:nowrap}
.btns2{display:grid;grid-template-columns:1.2fr 1fr;gap:10px}.btns2 .btn{flex:none}
.lk-rail{position:relative;height:16px;margin:2px 4px 4px}
.lk-rail:before{content:"";position:absolute;left:0;right:0;top:7px;height:2px;background:var(--bd);border-radius:2px}
.lk-rail i.f{position:absolute;left:0;top:6px;height:4px;border-radius:3px;background:var(--gold)}
.lk-rail i.d{position:absolute;top:2px;width:12px;height:12px;border-radius:50%;transform:translateX(-50%);border:2px solid var(--gold);background:var(--bg);box-sizing:border-box}
.lk-rail i.d.on{background:var(--gold);box-shadow:0 0 6px var(--gold)}
.det-back{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.72);display:flex;align-items:flex-end;justify-content:center}
.det-sheet{width:100%;max-width:460px;max-height:88vh;display:flex;flex-direction:column;border-radius:18px 18px 0 0;border:1px solid var(--bd);border-bottom:0;background:var(--bg);box-shadow:0 -10px 40px #000a}
.det-head{display:flex;align-items:center;gap:8px;padding:14px 16px 6px}.det-head h3{margin:0;flex:1;color:var(--gold);font-size:19px}
.det-note{padding:0 16px 8px;font-size:12.5px;color:var(--mut);line-height:1.45}
.det-body{overflow:auto;padding:0 12px 12px;flex:1;min-height:0;display:flex;flex-direction:column;gap:10px}
.det-all{display:flex;justify-content:flex-end}.det-all span{color:var(--gold);font-size:13.5px;cursor:pointer}
.lk-it{display:grid;grid-template-columns:26px 1fr auto;gap:10px;align-items:center;padding:10px 6px;border-top:1px solid var(--bd)}
.lk-it.sel{background:rgba(255,255,255,.05);border-radius:10px}
.lk-cb{width:22px;height:22px;border-radius:7px;border:2px solid var(--gold);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;color:var(--bg);cursor:pointer}
.lk-cb.on{background:var(--gold)}.lk-cb.off{border-color:var(--mut);opacity:.45;cursor:default}
.lk-n{font-size:15px;font-weight:700}.lk-s{font-size:12.5px;color:var(--mut);margin-top:1px}.lk-w{text-align:right}.lk-d{font-size:15px;font-weight:700}
.lk-tag{display:inline-block;margin-top:2px;font-size:12px;padding:0 9px;border-radius:999px;border:1px solid var(--bd)}
.lk-tag.ok{color:var(--teal);border-color:var(--teal)}.lk-tag.wait{color:var(--gold);border-color:var(--gold)}.lk-tag.done{color:var(--mut)}
.det-foot{padding:10px 16px 16px;border-top:1px solid var(--bd);display:flex;flex-direction:column;gap:8px}
.det-sum{display:flex;justify-content:space-between;font-size:14px}
.det-wrap{display:flex;flex-direction:column;gap:8px}
`; document.head.appendChild(st); })();
S.det = null; S.lkSel = []; S.sellOnly = null;
const TOKSYM = () => (typeof BRAND !== 'undefined' ? BRAND : 'EVER');
function dDate(sec) { return new Date(sec * 1000).toLocaleDateString(LOCALES[S.lang] || 'en-US'); }
function ordersDetailBody() {
  return liveOrders().slice().reverse().map((o) => `<div class="det-wrap">${orderCard(o)}<button class="btn dark" data-act="ordsell" data-v="${o.addr}" ${o.tracked > 0n ? '' : 'disabled'}>${t('sell1')}</button></div>`).join('');
}

function lockCard(d) {
  const items = (d.locks || []).filter((x) => !x.sold);
  if (!items.length) return '';
  const now = Math.floor(Date.now() / 1000) + TOFF;
  const ready = items.filter((x) => x.unlockAt <= now).length;
  const total = items.reduce((a, x) => a + x.amount, 0n);
  const lo = Math.min(...items.map((x) => x.unlockAt)), hi = Math.max(...items.map((x) => x.unlockAt));
  let rail = '';
  if (items.length > 1 && hi > lo) {
    rail = `<div class="lk-rail"><i class="f" style="width:${Math.max(0, Math.min(100, ((now - lo) / (hi - lo)) * 100))}%"></i>${items.map((x) => `<i class="d${x.unlockAt <= now ? ' on' : ''}" style="left:${((x.unlockAt - lo) / (hi - lo)) * 100}%"></i>`).join('')}</div>`;
  }
  return `<div class="card"><div class="row"><div class="h3">${t('lock_title')}</div><span class="cnt-pill">${t('pill_lock', { n: items.length, r: ready })}</span></div>
    <div class="row"><span class="muted">${t('lk_total')}</span><span>${num(total, 0)} ${TOKSYM()}${d.tokU ? `<div class="xs teal" style="text-align:right">≈ ${num(d.tokU(total))} U</div>` : ''}</span></div>
    <div class="row"><span class="muted">${t('lk_range')}</span><span>${lo === hi ? dDate(lo) : dDate(lo) + ' — ' + dDate(hi)}</span></div>${rail}
    <div class="btns2"><button class="btn gold" data-act="lkallgo" ${ready ? '' : 'disabled'}>${t('lk_all')}</button><button class="btn dark" data-act="detopen" data-v="lock">${t('detail_label')}</button></div>
    <div class="xs muted">${t('lk_hint')}</div></div>`;
}
async function lockSellMany(ids) {
  for (const id of ids) {
    await doLockSell(id);
    const it = (S.d.locks || []).find((x) => x.id === id);
    if (!it || !it.sold) break;
  }
  S.lkSel = []; render();
}
function lockReadyIds() { const now = Math.floor(Date.now() / 1000) + TOFF; return (S.d.locks || []).filter((x) => !x.sold && x.unlockAt <= now).map((x) => x.id); }

function detailHtml() {
  if (!S.det) return '';
  let title, note = '', body = '', foot = '';
  if (S.det === 'orders') { title = t('ord_title'); body = ordersDetailBody(); }
  else if (S.det === 'lock') {
    title = t('lk_title2'); note = t('lk_note');
    const now = Math.floor(Date.now() / 1000) + TOFF, items = (S.d.locks || []).slice().sort((a, b) => a.id - b.id), rd = lockReadyIds();
    S.lkSel = S.lkSel.filter((id) => rd.includes(id));
    body = `<div class="det-all"><span data-act="lkall">☑ ${t('lk_sel_all')}</span></div>` + items.map((x) => {
      const isReady = !x.sold && x.unlockAt <= now, on = S.lkSel.includes(x.id);
      const tag = x.sold ? `<span class="lk-tag done">${t('lk_sold')}</span>` : isReady ? `<span class="lk-tag ok">${t('lk_ready')}</span>` : `<span class="lk-tag wait">${t('lk_left', { d: Math.max(1, Math.ceil((x.unlockAt - now) / 86400)) })}</span>`;
      return `<div class="lk-it${on ? ' sel' : ''}"><div class="lk-cb${on ? ' on' : ''}${isReady ? '' : ' off'}" ${isReady ? `data-act="lksel" data-v="${x.id}"` : ''}>${on ? '✓' : ''}</div><div><div class="lk-n">${t('lk_n', { n: x.id + 1 })} · ${num(x.amount, 0)} ${TOKSYM()}</div><div class="lk-s">${S.d.tokU ? '≈ ' + num(S.d.tokU(x.amount)) + ' U · ' : ''}${t('lk_bought', { d: dDate(x.unlockAt - 365 * 86400) })}</div></div><div class="lk-w"><div class="lk-d">${dDate(x.unlockAt)}</div>${tag}</div></div>`;
    }).join('');
    const tot = items.filter((x) => S.lkSel.includes(x.id)).reduce((a, x) => a + x.amount, 0n);
    foot = `<div class="det-foot"><div class="det-sum"><span>${t('lk_sel', { n: S.lkSel.length, a: num(tot, 0) + ' ' + TOKSYM() })}</span><span class="teal">${S.d.tokU && tot > 0n ? '≈ ' + num(S.d.tokU(tot)) + ' U' : ''}</span></div><button class="btn gold big" data-act="lkgo" ${S.lkSel.length ? '' : 'disabled'}>${t('lk_sell_sel')}</button></div>`;
  }
  return `<div class="det-back" data-act="detbg"><div class="det-sheet"><div class="det-head"><h3>${title}</h3><button class="btn dark sm-b" data-act="detclose">${t('lk_close')}</button></div>${note ? `<div class="det-note">${note}</div>` : ''}<div class="det-body">${body}</div>${foot}</div></div>`;
}

function render() {
  const app = $('#app'); if (!app) return;
  const ae = document.activeElement; const keep = ae && ae.id ? { id: ae.id, s: ae.selectionStart } : null;
  let body = ''; let isRules = false;
  if (S.page === 'home') body = pageHome();
  else if (S.page === 'buy' || S.page === 'node') body = pageBuy();
  else if (S.page === 'hist') body = pageHist();
  else if (S.page === 'lp') body = pageLp();
  else if (S.page === 'team' && PROMO) body = pageTeam();
  else { body = pageRules(); isRules = true; }
  const ds0 = (document.querySelector('.det-body') || {}).scrollTop || 0;
  app.innerHTML = header() + `<main>${body}</main>` + nav() + bonusModalHtml() + histDetailHtml() + detailHtml() + '<div id="toasts"></div>';
  { const nb = document.querySelector('.det-body'); if (nb) nb.scrollTop = ds0; }
  drawToasts();
  if (isRules && window.RULESX) { try { window.RULESX.after(); } catch (e) {} }
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch (e) {} } }
  if (S.sellOpen) estSell();
}

// ------------------------------------------------------------------ 估算
function getRef() {
  if (!PROMO) return null;
  let r = null; try { r = localStorage.getItem(PFX + 'ref'); } catch (e) {}
  if (r && ethers.isAddress(r) && (!S.account || r.toLowerCase() !== S.account.toLowerCase())) return ethers.getAddress(r);
  return null;
}
async function amountsOut(amountIn, path) {
  try { const r = await R.router.getAmountsOut(amountIn, path); return r[r.length - 1]; } catch (e) { return null; }
}
// 卖币：按池子当前储备，算出能收到多少 WBNB（已扣 10% 税）；cum = 前面已经卖掉的数量（订单一个接一个卖，后一个价格已被前一个推动）
function sellOutWbnb(amount, prior) {
  const d = S.d; if (!d.rToken || !d.rBnb) return null;
  let rT = d.rToken, rW = d.rBnb;
  if (prior > 0n) { const net = (prior * (100n - TAXB)) / 100n, o = pcOut(net, rT, rW); rT += net; rW -= o; }
  return pcOut((amount * (100n - TAXB)) / 100n, rT, rW);
}
function sellMin(est) { const m = pctMul(est, NET.sellAdj * (1 - S.slip / 100)); return m > 0n ? m : 1n; }
let sellTimer;
function estSell() {
  clearTimeout(sellTimer);
  sellTimer = setTimeout(() => {
    const tot = liveOrders().filter((o) => !S.sellOnly || o.addr === S.sellOnly).reduce((x, o) => x + o.tracked, 0n);
    const amt = (tot * BigInt(S.sellPct)) / 100n;
    const w = sellOutWbnb(amt, 0n), el = $('#sellest');
    if (!el) return;
    if (w === null) { el.textContent = '—'; return; }
    const u = S.d.bnbU ? S.d.bnbU(w) : 0n;
    el.textContent = t('about') + ' ' + num(u, 2) + ' U · ' + t('sell_split', { a: num((u * 70n) / 100n, 2), b: num((u * 30n) / 100n, 2) });
  }, 150);
}

// ------------------------------------------------------------------ 操作
async function validRef() {
  const r = getRef(); if (!r) return null;
  try {
    const m = await R.ledger.members(r);
    if (m && m.registered) return r;
    try { localStorage.removeItem(PFX + 'ref'); } catch (e) {}
    return null;
  } catch (e) { return r; }
}
async function doRegister() {
  const rf = await validRef();
  if (!(await runTx(() => W.entry.register(rf || ZERO), 'Register'))) return;
  await refresh();
}
// 1% 锁币最少要买到多少币（按池子现价，扣 10% 税，再留滑点）
function minLockFor(wbnbIn) {
  const d = S.d; if (!d.rToken || !d.rBnb) return 1n;
  const out = (pcOut(wbnbIn, d.rBnb, d.rToken) * (100n - TAXB)) / 100n;
  const m = pctMul(out, NET.buyAdj * (1 - S.slip / 100)); return m > 0n ? m : 1n;
}
async function doBuy() {
  let amt; try { amt = ethers.parseUnits(String(S.buyAmt || '0'), 18); } catch (e) { return toast(t('bad_amount'), 'err'); }
  const valU = buyValueU();
  if (valU < 50.5 && !(S.payUsdt && valU >= 50)) return toast(t('min_buy_err'), 'err');
  const sponsor = S.d.m && S.d.m.registered ? ZERO : (await validRef()) || ZERO;
  if (S.payUsdt) {
    if (amt > S.d.usdtBal) return toast(t('no_balance'), 'err');
    if (!(await ensureAllowance(R.usdt, A.entry, amt))) return;
    const w = await amountsOut(amt / 100n, [A.usdt, A.wbnb]);
    const minLock = w === null ? 1n : minLockFor(w);
    if (await runTx(() => W.entry.buyUsdt(sponsor, amt, minLock, dl()), 'Buy ' + num(amt) + ' U')) { S.buyAmt = ''; await refresh(); }
  } else {
    if (amt + ethers.parseUnits('0.003', 18) > S.d.bnbBal) return toast(t('no_balance_gas'), 'err');
    const minLock = minLockFor(amt / 100n);
    if (await runTx(() => W.entry.buyBnb(sponsor, minLock, dl(), { value: amt }), 'Buy ' + num(amt, 4) + ' BNB')) { S.buyAmt = ''; await refresh(); }
  }
}
async function doReinvest() {
  let amt; try { amt = ethers.parseUnits(String(S.reAmt || '0'), 18); } catch (e) { return toast(t('bad_amount'), 'err'); }
  if (amt < 50n * E18) return toast(t('min_buy_err'), 'err');
  if (amt > (S.d.reinv || 0n)) return toast(t('no_balance'), 'err');
  const w = await amountsOut(amt / 100n, [A.usdt, A.wbnb]);
  const minLock = w === null ? 1n : minLockFor(w);
  if (await runTx(() => W.entry.reinvestBuy(amt, minLock, dl()), 'Reinvest ' + num(amt) + ' U')) { S.reAmt = ''; await refresh(); }
}
async function doBuyToday() {
  for (const o of liveOrders().filter((x) => !x.closed && !x.boughtToday)) {
    if (!(await runTx(() => orderW(o.addr).buyToday(), 'Buy today #' + o.n))) break;
  }
  await refresh();
}
async function doSell() {
  const tok = S.sellUsdt ? R.usdt : null;
  const b0 = S.sellUsdt ? await safe(tok.balanceOf(S.account), 0n) : await safe(rp.getBalance(S.account), 0n);
  const list = liveOrders().filter((x) => x.tracked > 0n && (x.tracked * BigInt(S.sellPct)) / 100n > 0n && (!S.sellOnly || x.addr === S.sellOnly));
  if (list.length > 1) {
    const addrs = [], amts = [], mins = [];
    let cum = 0n, prevEst = 0n;
    for (const o of list) {
      const amt = (o.tracked * BigInt(S.sellPct)) / 100n;
      const est = sellOutWbnb(amt, cum); cum += amt;
      addrs.push(o.addr); amts.push(amt); mins.push(est === null ? 1n : sellMin(est));
      prevEst = est || prevEst;
    }
    const fw = wrapW(new ethers.Contract(A.factory, ABI.factory, S.signer));
    await runTx(() => fw.sellMany(addrs, amts, mins, S.sellUsdt, dl()), 'Sell ' + list.length + ' orders');
  } else {
    for (const o of list) {
      const amt = (o.tracked * BigInt(S.sellPct)) / 100n;
      const est = sellOutWbnb(amt, 0n);
      if (!(await runTx(() => orderW(o.addr).sell(amt, S.sellUsdt, est === null ? 1n : sellMin(est), dl()), 'Sell #' + o.n + ' ' + num(amt, 0)))) break;
    }
  }
  const b1 = S.sellUsdt ? await safe(tok.balanceOf(S.account), 0n) : await safe(rp.getBalance(S.account), 0n);
  if (b1 > b0) toast(t(S.sellUsdt ? 'got_u' : 'got_bnb', { a: num(b1 - b0, S.sellUsdt ? 2 : 5) }), 'ok', 9000);
  S.sellOpen = false; S.sellOnly = null; await refresh();
}
async function doLockSell(id) {
  const it = (S.d.locks || []).find((x) => x.id === id); if (!it) return;
  const est = sellOutWbnb(it.amount, 0n);
  const b0 = await safe(rp.getBalance(S.account), 0n);
  if (await runTx(() => W.lock.sell(id, false, est === null ? 1n : sellMin(est), dl()), 'Sell locked #' + id)) {
    const b1 = await safe(rp.getBalance(S.account), 0n); if (b1 > b0) toast(t('got_bnb', { a: num(b1 - b0, 5) }), 'ok', 9000);
    await refresh();
  }
}
async function doNode() {
  const q = BigInt(Math.max(1, parseInt(S.nodeQty) || 1));
  const cost = q * 100n * E18;
  if (cost > S.d.usdtBal) return toast(t('no_balance'), 'err');
  if (!(await ensureAllowance(R.usdt, A.nodes, cost))) return;
  if (await runTx(() => W.nodes.buy(q), 'NODE x' + q)) await refresh();
}
async function doClaimAll() {
  const d = S.d; let any = false;
  const bm = d.bonusMonths || [];
  if ((d.pLP > 0n || d.pHold > 0n || d.pNode > 0n) && (await runTx(() => W.dist.claimAll(), 'Claim all dividends'))) any = true;
  if (PROMO && bm.length && (await runTx(() => W.bonus.claimMany(bm.map((b) => b.month)), 'Claim bonus'))) any = true;
  if (!any) toast(t('nothing'), 'info');
  await refresh();
}
// 和合约 LPM 同一套算法：用二分法分出一部分 BNB 去买币，再算铸出多少 LP
async function lpEstUnits(amt, useUsdt) {
  const d = S.d; if (!d.rToken || !d.rBnb) return 1n;
  let w = amt;
  if (useUsdt) { const o = await amountsOut(amt, [A.usdt, A.wbnb]); if (o === null) return 1n; w = (o * 99n) / 100n; }
  const rT = d.rToken, rW = d.rBnb;
  let lo = 0n, hi = w;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2n, e = pcOut(mid, rW, rT), rest = w - mid;
    if (rest * (rT - e) > e * (rW + mid)) lo = mid; else hi = mid;
  }
  const sp = (lo + hi) / 2n, e = pcOut(sp, rW, rT), rest = w - sp;
  const ts = d.lpTotal; const a = (ts * e) / (rT - e), b = (ts * rest) / (rW + sp);
  return a < b ? a : b;
}
async function doLpAdd() {
  let amt; try { amt = ethers.parseUnits(String(S.lpAmt || '0'), 18); } catch (e) { return toast(t('bad_amount'), 'err'); }
  if (amt <= 0n) return toast(t('bad_amount'), 'err');
  if (S.lpUseUsdt) { if (amt > S.d.usdtBal) return toast(t('no_balance'), 'err'); }
  else if (amt + ethers.parseUnits('0.003', 18) > S.d.bnbBal) return toast(t('no_balance_gas'), 'err');
  if (S.lpUseUsdt && !(await ensureAllowance(R.usdt, A.lpm, amt))) return;
  let minUnits = 1n;
  try { minUnits = pctMul(await lpEstUnits(amt, S.lpUseUsdt), 0.8 * (1 - S.slip / 100)); if (minUnits < 1n) minUnits = 1n; } catch (e) {}
  const ok = S.lpUseUsdt
    ? await runTx(() => W.lpm.add(amt, minUnits, dl()), 'LP add ' + num(amt) + ' USDT')
    : await runTx(() => W.lpm.add(0n, minUnits, dl(), { value: amt }), 'LP add ' + num(amt, 4) + ' BNB');
  if (ok) { S.lpAmt = ''; await refresh(); }
}
async function doLpRemove() {
  const d = S.d; const u = (d.units * BigInt(remBps())) / 10000n; if (u <= 0n) return;
  const est = remOutBnb(remBps());
  let min = pctMul(est, NET.removeAdj * (1 - S.slip / 100)); if (min < 1n) min = 1n;
  const b0 = await safe(rp.getBalance(S.account), 0n);
  if (await runTx(() => W.lpm.remove(u, min, dl()), 'LP remove ' + (remBps() / 100) + '%')) {
    const b1 = await safe(rp.getBalance(S.account), 0n); if (b1 > b0) toast(t('got_bnb', { a: num(b1 - b0, 5) }), 'ok', 9000);
    S.lpRemU = ''; await refresh();
  }
}
function maybeBonusModal() {
  if (!PROMO || S.bonusShown || !S.d.bonusMonths || !S.d.bonusMonths.length || S.page === 'rules') return;
  S.bonusShown = true; S.bonusModal = S.d.bonusMonths[0]; render();
}

// ------------------------------------------------------------------ 事件
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  const menu = $('#langmenu');
  if (!el) { if (menu && !menu.hidden && !ev.target.closest('.langmenu')) { menu.hidden = true; S.langOpen = false; } return; }
  const a = el.dataset.act, v = el.dataset.v;
  if (a === 'langmenu') { menu.hidden = !menu.hidden; S.langOpen = !menu.hidden; return; }
  if (a === 'lang') { const v = el.dataset.l; S.lang = v; S.langOpen = false; try { localStorage.setItem(PFX + 'lang', v); } catch (e) {} document.documentElement.lang = LOCALES[v]; render(); return; }
  if (a === 'go') { S.page = el.dataset.p; S.sellOpen = false; location.hash = '#' + S.page; render(); window.scrollTo(0, 0); if (S.page === 'team' && S.account && !S.team) loadTeam(); if (S.page === 'hist' && S.account && !S.hist) loadHistory(); return; }
  if (a === 'stab') { S.sTab = v; render(); return; }
  if (a === 'prange') { S.pRange = v; render(); return; }
  if (a === 'connect') return connect();
  if (a === 'copy') { try { await navigator.clipboard.writeText(el.dataset.v); } catch (e) {} toast(t('copied'), 'ok', 1500); return; }
  if (a === 'register') return doRegister();
  if (a === 'buytoday') return doBuyToday();
  if (a === 'detopen') { S.det = v; S.lkSel = []; render(); return; }
  if (a === 'detclose') { S.det = null; render(); return; }
  if (a === 'detbg') { if (ev.target === el) { S.det = null; render(); } return; }
  if (a === 'ordsell') { S.sellOnly = el.dataset.v; S.sellOpen = true; S.sellPct = 100; S.det = null; render(); const sp = $('#sellpanel'); if (sp) sp.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  if (a === 'lksel') { const id = +v, i = S.lkSel.indexOf(id); if (i >= 0) S.lkSel.splice(i, 1); else S.lkSel.push(id); render(); return; }
  if (a === 'lkall') { const rd = lockReadyIds(); S.lkSel = S.lkSel.length === rd.length ? [] : rd.slice(); render(); return; }
  if (a === 'lkgo') { if (S.lkSel.length) await lockSellMany(S.lkSel.slice().sort((x, y) => x - y)); return; }
  if (a === 'lkallgo') { const ids = lockReadyIds(); if (ids.length) await lockSellMany(ids); return; }
  if (a === 'sellopen') { S.sellOpen = !S.sellOpen; S.sellPct = 100; S.sellOnly = null; render(); return; }
  if (a === 'hgrp') { S.hf = v; S.hn = 20; render(); return; }
  if (a === 'hper') { S.hp = v; S.hn = 20; render(); return; }
  if (a === 'hmore2') { S.hn = (S.hn || 20) + 20; render(); return; }
  if (a === 'hdetail') { S.hd = hRows().find((x) => String(x.i) === v) || null; render(); return; }
  if (a === 'hclose') { S.hd = null; render(); return; }
  if (a === 'hbg') { if (ev.target === el) { S.hd = null; render(); } return; }
  if (a === 'histrefresh') { loadHistory(true); return; }
  if (a === 'histmore') { S.hOpen[el.dataset.v] = !S.hOpen[el.dataset.v]; render(); return; }
  if (a === 'sellto') { S.sellUsdt = v === '1'; render(); return; }
  if (a === 'sellpct') { S.sellPct = +v; render(); return; }
  if (a === 'sellgo') return doSell();
  if (a === 'mode') { S.mode = v; try { localStorage.setItem(PFX + 'mode', v); } catch (e) {} render(); return; }
  if (a === 'paytoken') { S.payUsdt = v === '1'; S.buyAmt = ''; render(); return; }
  if (a === 'buygo') return doBuy();
  if (a === 'remax') { S.reAmt = fl3(S.d.reinv || 0n); render(); return; }
  if (a === 'reinvgo') return doReinvest();
  if (a === 'exitgo') { if (LAY !== 'o') { S.sTab = 'reinv'; render(); } setTimeout(() => { const i = document.querySelector('[data-act="reinvgo"]'); if (i) i.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200); return; }
  if (a === 'locksell') return doLockSell(+el.dataset.id);
  if (a === 'nodeq') { S.nodeQty = Math.max(1, (parseInt(S.nodeQty) || 1) + +v); render(); return; }
  if (a === 'nodego') return doNode();
  if (a === 'claimnode') { if (await runTx(() => W.dist.claimNode(), 'Claim NODE')) await refresh(); return; }
  if (a === 'claimlp') { if (await runTx(() => W.dist.claimLP(), 'Claim LP')) await refresh(); return; }
  if (a === 'histolder') return histOlder();
  if (a === 'claimall') return doClaimAll();
  if (a === 'lptab') { S.lpTab = v; render(); return; }
  if (a === 'lptoken') { S.lpUseUsdt = v === '1'; S.lpAmt = ''; render(); return; }
  if (a === 'lppct') { S.lpPct = +v; S.lpRemU = lpTotU() > 0 ? String(Math.floor((lpTotU() * +v) / 100 * 1000) / 1000) : ''; render(); return; }
  if (a === 'lpmax') { S.lpPct = 100; S.lpRemU = lpTotU() > 0 ? String(Math.floor(lpTotU() * 1000) / 1000) : ''; render(); return; }
  if (a === 'lpadd') return doLpAdd();
  if (a === 'lprem') return doLpRemove();
  if (a === 'bonusclaim') { S.bonusModal = null; render(); if (await runTx(() => W.bonus.claim(+el.dataset.m), 'Claim bonus')) await refresh(); return; }
  if (a === 'bonuslater') { S.bonusModal = null; render(); return; }
});
document.addEventListener('input', (ev) => {
  const id = ev.target.id;
  if (ev.target.tagName === 'INPUT' && ev.target.inputMode === 'decimal') { const raw = ev.target.value, cut = nn(raw); if (/\d/.test(raw) && cut !== raw && raw.replace(/,/g, '') !== cut && /\.\d{4,}/.test(raw.replace(',', '.'))) ev.target.value = cut; }
  if (id === 'amt') { S.buyAmt = nn(ev.target.value); const al = $('#alloc'); if (al) al.innerHTML = allocHtml(); const bv = $('#buyval'); if (bv) bv.textContent = buyValText(); updBuy(); }
  else if (id === 'reamt') { S.reAmt = nn(ev.target.value); }
  else if (id === 'lprem') { S.lpRemU = nn(ev.target.value); const w = $('#remwarn'), e3 = $('#remest'); if (w) w.textContent = remWarn(); if (e3) e3.textContent = remEst(); document.querySelectorAll('[data-act=lppct]').forEach((x) => x.classList.remove('on')); }
  else if (id === 'lpamt') { S.lpAmt = nn(ev.target.value); const e2 = $('#lpest'); if (e2) e2.textContent = lpEstText(); }
});

// ------------------------------------------------------------------ 启动
async function boot() {
  S.lang = detectLang(); document.documentElement.lang = LOCALES[S.lang];
  document.title = BRAND;
  const q = new URLSearchParams(location.search).get('ref');
  if (PROMO && q && ethers.isAddress(q)) { try { localStorage.setItem(PFX + 'ref', ethers.getAddress(q)); } catch (e) {} }
  const h = (location.hash || '').replace('#', '');
  if (['home', 'buy', 'node', 'lp', 'team', 'rules', 'hist'].includes(h) && (PROMO || h !== 'team')) S.page = h;
  initContracts();
  render();
  hookWallet();
  await loadPublic().catch(() => {});
  render();
  await tryRestore();
  if (S.page === 'team' && S.account) loadTeam();
  setInterval(() => { if (S.account && !document.hidden) refresh(); }, 30000);
  window.__app = { S, refresh, loadTeam, loadPriceHist };
}
window.addEventListener('DOMContentLoaded', boot);
})();
