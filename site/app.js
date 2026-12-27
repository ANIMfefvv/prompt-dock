// PromptDock 官网：中 / EN 双语切换（默认跟随浏览器语言，选择会记在 localStorage）
(function () {
  var I18N = {
    zh: {
      'doc.title': 'PromptDock 提示坞 — 与豆包双向互通的 Prompt 工作台',
      'doc.desc': 'PromptDock 是一个本地桌面 Prompt 工作台：直接用豆包账号里的 21 个模型（消耗个人额度，免 API Key），也能接入 24 家 API 服务商；同时通过本地 MCP 服务把 30 个工具交给豆包或任意 MCP 客户端。',
      'nav.features': '功能',
      'nav.mcp': 'MCP',
      'nav.gallery': '界面',
      'nav.download': '下载',
      'nav.github': 'GitHub',
      'hero.eyebrow': 'v0.3.1 · P2.1 模型中心',
      'hero.title': '把豆包登录态，<br />变成你的 Prompt 工作台。',
      'hero.sub': 'PromptDock 是一个本地桌面应用：直接用豆包账号里的 21 个模型优化提示词（消耗个人额度，免 API Key），也能接入 24 家 API 服务商；同时把 30 个工具通过本地 MCP 交给豆包或任意 MCP 客户端。数据只在本机。',
      'hero.cta1': '下载 v0.3.1',
      'hero.cta2': '了解 MCP 接入 ›',
      'hero.fine': 'Windows 10/11 x64 · 安装向导 + 免安装 zip · AGPL-3.0-only',
      'hero.cap': '工作台：8 个常用功能入口、示例提示词、模板库与收藏面板；输入框底部的模型条一键切换豆包账号模型或 API 模型',
      'hero.alt': 'PromptDock v0.3.1 工作台界面截图',

      'bidir.kicker': '双向互通',
      'bidir.title': '一个应用，两个方向。',
      'b1.tag': '豆包账号 → 你的模型',
      'b1.title': '用豆包账号里的模型，当模型后端。',
      'b1.desc': '点右上角状态胶囊，底部内嵌豆包网页，登录一次长期复用。工作台的模型条可直接选豆包账号里的 21 个模型（自动 / 豆包 / DeepSeek / Kimi / Qwen / GLM / MiniMax / MiMo / Step）与推理强度，消耗的是你自己的豆包个人账号额度；也可以接入任意 API 服务商。结果流式回填，不满意就写一句修改意见继续迭代。',
      'b2.tag': '你 → 豆包的工具',
      'b2.title': '把你提示词库，变成豆包能调用的工具。',
      'b2.desc': '内置本地 MCP 服务（Streamable HTTP，127.0.0.1 + Bearer 令牌）。豆包、Cursor、Claude Code 等任意 MCP 客户端都能调用优化、评测、模板、收藏、历史、上下文与导出工具；每次调用都写入日志。',

      'new.kicker': 'v0.3.1 新变化',
      'new.title': '为 v0.3.1 补齐的每一处。',
      't1.title': '模型中心 · 豆包账号',
      't1.desc': '输入框底部的模型条直接选豆包账号里的 21 个模型（带倍率 / 限时标签），还能调推理强度（自动 / 低 / 中 / 高）—— 消耗你自己的豆包个人账号额度，免 API Key。',
      't2.title': '24 家 API 服务商随便接',
      't2.desc': '国内 12 家、海外 10 家、本地 Ollama 与自定义 OpenAI 兼容接口：填 Key → 保存并拉取模型 → 测试连通 → 在模型条里直接用。Key 用系统加密（Windows DPAPI）存在本机。',
      't3.title': '首页不再空',
      't3.desc': '8 个常用功能入口一眼看懂能做什么：优化提示词、系统提示词、迭代优化、评测打分、对比两版、提取变量、图像提示词、视频提示词 —— 点一下就开始。',
      't4.title': '模板库与收藏',
      't4.desc': '20 个原创内置模板 + 「我的收藏」面板就在工作台下方，点一张卡片即填入输入框；模板的 {{变量}} 用弹窗填写；结果区一键「收藏」「存为模板」。',
      't5.title': '项目（上下文）切换',
      't5.desc': '侧边栏顶部可新建与切换项目，历史记录按项目隔离；旧历史自动归入默认项目，打开就能用。',
      't6.title': '两种下载形态',
      't6.desc': 'PromptDock-Setup-0.3.1-win-x64.exe 安装向导，或 PromptDock-0.3.1-win-x64.zip 免安装绿色版，解压即用。',

      'mcp.kicker': 'MCP 接入',
      'mcp.title': '三步，把你的提示词库接进豆包。',
      'mcp.s1': '打开「设置 → MCP 服务」，确认状态为「运行中 · 127.0.0.1:18765」。',
      'mcp.s1s': '可在同一面板里开关服务、改端口、重新生成令牌。',
      'mcp.s2': '点「复制配置（含令牌）」，把 JSON 贴进 MCP 客户端的配置文件。',
      'mcp.s2s': '也可以按客户端说明手填 URL 与 Authorization 头。',
      'mcp.s3': '直接调用工具：optimize_prompt、evaluate_prompt、compare_prompt、list_templates、search_favorites、list_history……',
      'mcp.s3s': '模板与收藏同时作为 MCP Resources 暴露，内置模板同时注册为 MCP Prompts。',
      'mcp.copy': '复制',
      'mcp.copied': '已复制 ✓',
      'mcp.note': '服务只监听 127.0.0.1，校验 Host 头与 Authorization: Bearer <64 位随机令牌>（恒定时间比较）；令牌可随时重新生成；端口范围 1024–65535。',

      'tools.kicker': '工具清单',
      'tools.title': '30 个工具，7 个分组。',
      'tools.optimize': '优化',
      'tools.templates': '模板',
      'tools.favorites': '收藏',
      'tools.history': '历史',
      'tools.contexts': '上下文',
      'tools.media': '图像 / 视频',
      'tools.mediaNote': '后两个为 v0.5.0 占位，调用会返回明确提示',
      'tools.system': '系统',

      'gallery.kicker': '界面',
      'gallery.title': '实拍界面。',
      'g1.cap': '模型条：豆包账号 21 个模型（自动 / 豆包 / DeepSeek / Kimi / Qwen / GLM / MiniMax / MiMo / Step，带倍率标签）+ 推理强度 + 你接入的 API 模型',
      'g2.cap': '模型中心：豆包账号（登录状态 / 当前模型 / 推理强度 / 21 个模型）+ 24 家 API 服务商（全部 / 国内 / 海外 / 本地 · 自定义）',
      'g3.cap': '设置 → 模型中心：豆包账号与推理强度、API 模型接入，全都在这一个页面里',
      'g4.cap': 'MCP 服务：开关、接入地址、端口、访问令牌、可一键复制的客户端配置',
      'g5.cap': '调用日志：每次 MCP 调用都记录，写操作可一键回滚',

      'dl.kicker': '下载',
      'dl.title': '两种方式，装上就用。',
      'dl.setup.badge': '推荐',
      'dl.setup.title': '安装向导',
      'dl.setup.desc': '双击安装：可选安装目录，自动创建桌面与开始菜单快捷方式，可在系统「应用和功能」里卸载。',
      'dl.setup.btn': '下载安装包（.exe）',
      'dl.zip.badge': '免安装',
      'dl.zip.title': '绿色便携版',
      'dl.zip.desc': '解压到任意目录，双击 PromptDock.exe 即可运行；数据同样保存在 %APPDATA%\\promptdock。',
      'dl.zip.btn': '下载 zip',
      'dl.note': '所有版本都在 GitHub Releases。安装包未签名，首次运行若遇 SmartScreen 提示，请点「更多信息 → 仍要运行」。仅支持 Windows 10/11 x64。',

      'road.kicker': '路线图',
      'road.title': '一阶段，一版本。',
      'road.h1': '版本',
      'road.h2': '阶段',
      'road.h3': '内容',
      'road.r0c': '模型条 + 模型中心：豆包账号 21 个模型、24 家 API 服务商、8 个常用功能入口、模板与收藏面板、项目切换（当前）',
      'road.r1c': '本地 MCP 服务（30 工具）+ Apple 风界面 + 双产物 + 官网 + 发布说明自动化',
      'road.r2': 'P3 全套工作台',
      'road.r2c': '模板 / 收藏 / 上下文 / 多轮优化 / 变量 / 评测界面',
      'road.r3': 'P4 多能力',
      'road.r3c': '图像 / 视频（generate_image、generate_video 落地）+ 可插拔 Provider（豆包网页 / 方舟 / OpenAI 兼容 / Ollama）',
      'road.r4': 'P5 迁移与发布',
      'road.r4c': '一键导入 PromptOptimizer 数据 + i18n + 公开发布',
      'road.r5': 'P6 双端',
      'road.r5c': '豆包桌面客户端 UI 自动化（自愈 + 校准）+ macOS',

      'foot.license': 'AGPL-3.0-only 许可证',
      'foot.releases': 'Releases',
      'foot.readme': 'README',
      'foot.disc': 'PromptDock 是个人开源项目，与字节跳动 / 豆包官方无关。豆包登录态自动化依赖你本人的登录会话，仅供个人学习与自用，请遵守豆包用户协议。'
    },
    en: {
      'doc.title': 'PromptDock — a prompt workbench that talks both ways with Doubao',
      'doc.desc': 'PromptDock is a local desktop prompt workbench: use the 21 models in your Doubao account (on your own quota, no API key) or connect any of 24 API providers, and expose 30 tools to Doubao or any MCP client through a built-in local MCP server.',
      'nav.features': 'Features',
      'nav.mcp': 'MCP',
      'nav.gallery': 'Gallery',
      'nav.download': 'Download',
      'nav.github': 'GitHub',
      'hero.eyebrow': 'v0.3.1 · P2.1 Model Center',
      'hero.title': 'Turn your Doubao session<br />into a prompt workbench.',
      'hero.sub': 'PromptDock is a local desktop app: optimize prompts with any of the 21 models in your Doubao account (on your own quota, no API key) or with any of 24 API providers, and expose 30 tools to Doubao or any MCP client through a built-in local MCP server. Your data never leaves this machine.',
      'hero.cta1': 'Download v0.3.1',
      'hero.cta2': 'How MCP works ›',
      'hero.fine': 'Windows 10/11 x64 · installer + portable zip · AGPL-3.0-only',
      'hero.cap': 'Workbench: 8 one-click quick entries, example prompts, template-library and favorites panels; the model bar under the prompt box switches between Doubao account models and API models',
      'hero.alt': 'PromptDock v0.3.1 workbench screenshot',

      'bidir.kicker': 'Two-way by design',
      'bidir.title': 'One app. Two directions.',
      'b1.tag': 'Doubao account → your model',
      'b1.title': 'Use the models in your Doubao account as the model backend.',
      'b1.desc': 'Click the status pill at the top right and the Doubao web page opens embedded at the bottom — log in once and stay logged in. The model bar picks any of the 21 models in your Doubao account (Auto / Doubao / DeepSeek / Kimi / Qwen / GLM / MiniMax / MiMo / Step) plus reasoning effort, drawing on your own Doubao personal quota; you can also plug in any API provider. Results stream in, and a one-line revision keeps iterating.',
      'b2.tag': 'You → Doubao\'s tools',
      'b2.title': 'Turn your prompt library into tools Doubao can call.',
      'b2.desc': 'A built-in local MCP server (Streamable HTTP, 127.0.0.1 + Bearer token). Doubao, Cursor, Claude Code and any MCP client can call optimization, evaluation, templates, favorites, history, contexts and export tools — and every call is logged.',

      'new.kicker': 'New in v0.3.1',
      'new.title': 'Everything added in v0.3.1.',
      't1.title': 'Model Center · Doubao account',
      't1.desc': 'The model bar under the prompt box picks any of the 21 models in your Doubao account (with multiplier / promo labels) and sets reasoning effort (Auto / Low / Medium / High) — all on your own Doubao personal quota, no API key.',
      't2.title': '24 API providers, your pick',
      't2.desc': '12 in China, 10 global, plus local Ollama and a custom OpenAI-compatible endpoint: paste a key → save & fetch models → test → use it right from the model bar. Keys are encrypted by the OS (Windows DPAPI) and stay local.',
      't3.title': 'A home screen that shows what it does',
      't3.desc': '8 one-click entries you can understand at a glance: optimize prompt, system prompt, iterate, evaluate, compare two versions, extract variables, image prompt, video prompt.',
      't4.title': 'Template library & favorites',
      't4.desc': '20 original built-in templates plus a Favorites panel right under the workbench — click a card to fill the input; fill {{variables}} in a dialog; one-click Favorite / Save as template on results.',
      't5.title': 'Projects (contexts)',
      't5.desc': 'Create and switch projects from the top of the sidebar; history is scoped per project, and existing records are migrated into the default project.',
      't6.title': 'Two download formats',
      't6.desc': 'PromptDock-Setup-0.3.1-win-x64.exe installer wizard, or PromptDock-0.3.1-win-x64.zip portable build — unzip and run.',

      'mcp.kicker': 'MCP setup',
      'mcp.title': 'Three steps to put your prompt library inside Doubao.',
      'mcp.s1': 'Open Settings → MCP and make sure the status reads “运行中 · 127.0.0.1:18765”.',
      'mcp.s1s': 'Toggle the service, change the port or regenerate the token from the same panel.',
      'mcp.s2': 'Click “复制配置（含令牌）” (copy config with token) and paste the JSON into your MCP client\'s config.',
      'mcp.s2s': 'You can also fill in the URL and Authorization header by hand.',
      'mcp.s3': 'Call tools directly: optimize_prompt, evaluate_prompt, compare_prompt, list_templates, search_favorites, list_history and more.',
      'mcp.s3s': 'Templates and favorites are also exposed as MCP resources; built-in templates are registered as MCP prompts.',
      'mcp.copy': 'Copy',
      'mcp.copied': 'Copied ✓',
      'mcp.note': 'The server binds to 127.0.0.1 only and validates the Host header plus Authorization: Bearer <64-char random token> (constant-time compare). Regenerate the token any time; ports 1024–65535 are accepted.',

      'tools.kicker': 'Tool list',
      'tools.title': '30 tools. 7 groups.',
      'tools.optimize': 'Optimize',
      'tools.templates': 'Templates',
      'tools.favorites': 'Favorites',
      'tools.history': 'History',
      'tools.contexts': 'Contexts',
      'tools.media': 'Image / video',
      'tools.mediaNote': 'the last two are v0.5.0 placeholders and return a clear message',
      'tools.system': 'System',

      'gallery.kicker': 'Gallery',
      'gallery.title': 'Real screenshots.',
      'g1.cap': 'Model bar: the 21 models in your Doubao account (Auto / Doubao / DeepSeek / Kimi / Qwen / GLM / MiniMax / MiMo / Step with multiplier labels) + reasoning effort + your API models',
      'g2.cap': 'Model Center: Doubao account (login state / current model / reasoning effort / 21 models) + 24 API providers (All / China / Global / Local & custom)',
      'g3.cap': 'Settings → Model Center: Doubao account, reasoning effort and API providers on one page',
      'g4.cap': 'MCP service: toggle, endpoint, port, access token and a one-click copyable client config',
      'g5.cap': 'Call log: every MCP call is recorded; write operations can be rolled back',

      'dl.kicker': 'Download',
      'dl.title': 'Two ways to install.',
      'dl.setup.badge': 'Recommended',
      'dl.setup.title': 'Installer wizard',
      'dl.setup.desc': 'Double-click to install: choose the folder, get desktop and Start-menu shortcuts, uninstall from Apps & features.',
      'dl.setup.btn': 'Download installer (.exe)',
      'dl.zip.badge': 'Portable',
      'dl.zip.title': 'Portable zip',
      'dl.zip.desc': 'Unzip anywhere and run PromptDock.exe; data still lives in %APPDATA%\\promptdock.',
      'dl.zip.btn': 'Download zip',
      'dl.note': 'All versions live on GitHub Releases. The installer is unsigned — if SmartScreen shows up on first launch, choose “More info → Run anyway”. Windows 10/11 x64 only.',

      'road.kicker': 'Roadmap',
      'road.title': 'One stage per version.',
      'road.h1': 'Version',
      'road.h2': 'Stage',
      'road.h3': 'Content',
      'road.r0c': 'Model bar + Model Center: 21 Doubao account models, 24 API providers, 8 quick entries, template & favorites panels, project switching (current)',
      'road.r1c': 'Local MCP server (30 tools) + Apple-style UI + installer & portable zip + website + automated release notes',
      'road.r2': 'P3 Full workbench',
      'road.r2c': 'UI for templates / favorites / contexts / multi-turn / variables / evaluation',
      'road.r3': 'P4 More capabilities',
      'road.r3c': 'Image / video (generate_image & generate_video go live) + pluggable providers (Doubao web / Ark / OpenAI-compatible / Ollama)',
      'road.r4': 'P5 Migration & launch',
      'road.r4c': 'One-click import from PromptOptimizer + i18n + public launch',
      'road.r5': 'P6 Dual client',
      'road.r5c': 'Doubao desktop client UI automation (self-healing + calibration) + macOS',

      'foot.license': 'AGPL-3.0-only license',
      'foot.releases': 'Releases',
      'foot.readme': 'README',
      'foot.disc': 'PromptDock is a personal open-source project and is not affiliated with ByteDance or Doubao. Automating your Doubao session relies on your own login; use it for personal learning only and follow Doubao\'s terms.'
    }
  };

  var STORAGE_KEY = 'promptdock.site.lang';

  function detectLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (e) {
      /* ignore */
    }
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'zh' || q === 'en') return q;
    var nav = (navigator.language || 'zh').toLowerCase();
    return nav.indexOf('zh') === 0 ? 'zh' : 'en';
  }

  var current = detectLang();

  function applyLang(lang) {
    current = lang;
    var dict = I18N[lang];
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = dict['doc.title'];
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', dict['doc.desc']);
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute('data-i18n');
      var val = dict[key];
      if (val === undefined) continue;
      if (el.hasAttribute('data-i18n-attr')) {
        el.setAttribute(el.getAttribute('data-i18n-attr'), val);
      } else if (el.hasAttribute('data-i18n-html')) {
        el.innerHTML = val;
      } else {
        el.textContent = val;
      }
    }
    var btn = document.getElementById('langBtn');
    if (btn) {
      btn.textContent = lang === 'zh' ? 'EN' : '中文';
      btn.setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文');
    }
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {
      /* ignore */
    }
  }

  function initCopy() {
    var btn = document.getElementById('copyCfg');
    var code = document.getElementById('cfgCode');
    if (!btn || !code) return;
    btn.addEventListener('click', function () {
      var text = code.innerText;
      var done = function () {
        btn.textContent = I18N[current]['mcp.copied'];
        setTimeout(function () {
          btn.textContent = I18N[current]['mcp.copy'];
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          fallbackCopy(text);
          done();
        });
      } else {
        fallbackCopy(text);
        done();
      }
    });
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) {
      /* ignore */
    }
    document.body.removeChild(ta);
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyLang(current);
    var btn = document.getElementById('langBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        applyLang(current === 'zh' ? 'en' : 'zh');
      });
    }
    initCopy();
  });
})();