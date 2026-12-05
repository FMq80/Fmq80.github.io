/* BAROD v2 — page motion, navigation and the interactive terminal */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reduceMQ.matches;
  var hasIO = 'IntersectionObserver' in window;
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ─── Nav state + mobile menu ─── */
  var nav = $('#nav'), menuBtn = $('#menuBtn'), menu = $('#menu');
  function setMenu(open) {
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  }
  menuBtn.addEventListener('click', function () { setMenu(menu.hidden); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });

  var sections = $$('main > section');
  var navLinks = $$('#navLinks a');
  var railNow = $('#railNow'), railFill = $('#railFill');
  function setActive(id) {
    navLinks.forEach(function (a) { a.setAttribute('aria-current', a.getAttribute('href') === '#' + id ? 'true' : 'false'); });
    var idx = Math.max(0, sections.findIndex(function (s) { return s.id === id; }));
    if (railNow) railNow.textContent = ('0' + idx).slice(-2);
  }
  if (hasIO) {
    var navIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { navIO.observe(s); });
  }

  /* ─── Reveal on enter (only when motion is welcome) ─── */
  if (!reduced && hasIO) {
    root.classList.add('motion');
    var revealIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, sib = $$(':scope > [data-reveal]', el.parentElement).indexOf(el);
        el.style.setProperty('--d', (Math.max(0, sib) % 6) * 0.08 + 's');
        el.classList.add('in');
        revealIO.unobserve(el);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    $$('[data-reveal]').forEach(function (el) { revealIO.observe(el); });
  }

  /* ─── Certificate focus → 3D monolith highlight ─── */
  var certs = $$('#ledger .cert');
  var hoverCert = -1, scrollCert = -1, lastSent = null;
  function emitCert() {
    var i = hoverCert >= 0 ? hoverCert : scrollCert;
    certs.forEach(function (c, k) { c.classList.toggle('is-on', k === i); });
    if (i !== lastSent) { lastSent = i; window.dispatchEvent(new CustomEvent('barod:cert', { detail: i })); }
  }
  certs.forEach(function (c, i) {
    c.addEventListener('mouseenter', function () { hoverCert = i; emitCert(); });
    c.addEventListener('mouseleave', function () { hoverCert = -1; emitCert(); });
  });

  /* ─── Scroll-linked values (CSS vars) ─── */
  var hero = $('#hero'), chain = $('#chain'), chapters = $$('.chapter');
  var ticking = false;
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  function update() {
    ticking = false;
    var y = window.scrollY, vh = window.innerHeight;
    nav.classList.toggle('scrolled', y > 40);
    var max = Math.max(1, document.documentElement.scrollHeight - vh);
    if (railFill) railFill.style.setProperty('--rp', (y / max).toFixed(4));

    // Active certificate = row nearest to the viewport centre while the ledger is on screen
    var best = -1, bestD = 1e9;
    certs.forEach(function (c, i) {
      var r = c.getBoundingClientRect(), mid = r.top + r.height / 2;
      if (r.bottom < vh * 0.15 || r.top > vh * 0.85) return;
      var d = Math.abs(mid - vh * 0.5);
      if (d < bestD) { bestD = d; best = i; }
    });
    scrollCert = best; emitCert();

    if (reduced) return;
    root.style.setProperty('--hp', clamp(y / (vh * 0.9), 0, 1).toFixed(4));
    chapters.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var p = clamp((r.top + r.height / 2 - vh / 2) / vh, -1.5, 1.5);
      s.style.setProperty('--p', p.toFixed(4));
    });
    if (chain) {
      var cr = chain.getBoundingClientRect();
      chain.style.setProperty('--cp', clamp((vh * 0.75 - cr.top) / cr.height, 0, 1).toFixed(4));
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();

  /* ─── Hero typing ─── */
  var phrases = ['./exploit --target corp.local', 'nmap -sV -sC 10.10.10.0/24', 'hashcat -m 13100 hashes.txt rockyou.txt', 'bloodhound-python -d corp.local -u admin', 'crackmapexec smb 10.10.10.0/24 --pass-pol', 'impacket-secretsdump corp/admin@DC01', 'rubeus.exe kerberoast /outfile:hashes.txt'];
  var typed = $('#typed');
  if (typed && !reduced) {
    var pi = 0, ci = 0, del = false;
    typed.textContent = '';
    (function tick() {
      var cur = phrases[pi];
      typed.textContent = del ? cur.slice(0, --ci) : cur.slice(0, ++ci);
      var t = del ? 30 : 65;
      if (!del && ci === cur.length) { t = 2800; del = true; }
      else if (del && ci === 0) { del = false; pi = (pi + 1) % phrases.length; t = 500; }
      setTimeout(tick, t);
    })();
  }

  /* ─── Interactive terminal (commands and copy carried over from the live site) ─── */
  var out = $('#termOutput'), inp = $('#termInput');
  if (!out || !inp) return;
  var hist = [], hI = -1;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CERTS = [{ a: 'CRTP', f: 'Certified Red Team Professional', b: 'Altered Security', c: '#ff6b35' }, { a: 'eCPPT', f: 'Certified Professional Penetration Tester', b: 'eLearnSecurity / INE', c: '#fb7185' }, { a: 'eWPT', f: 'Web Application Penetration Tester', b: 'eLearnSecurity / INE', c: '#00e5ff' }, { a: 'eWPTXv2', f: 'eXtreme Web Application Penetration Tester', b: 'eLearnSecurity / INE', c: '#bf5af2' }, { a: 'CAPT', f: 'Certified AD Penetration Tester', b: 'Hackviser', c: '#ffd60a' }, { a: 'CRTA', f: 'Certified Red Team Analyst', b: 'CyberWarFare Labs', c: '#ff2d55' }, { a: 'eJPT', f: 'Junior Penetration Tester', b: 'eLearnSecurity / INE', c: '#00e5ff' }];
  var SKILLS = [{ c: 'Offensive', i: ['Red Teaming', 'Penetration Testing', 'Exploit Development', 'Social Engineering', 'Physical Security'] }, { c: 'Web', i: ['OWASP Top 10', 'Advanced SQLi', 'XSS/CSRF/SSRF', 'XXE', 'Deserialization', 'API Testing'] }, { c: 'AD/Infra', i: ['Active Directory', 'Kerberoasting', 'Pass-the-Hash', 'DCSync', 'Lateral Movement', 'C2 Frameworks'] }, { c: 'Tools', i: ['Burp Suite', 'Cobalt Strike', 'BloodHound', 'Mimikatz', 'Nmap', 'Metasploit', 'CrackMapExec'] }];
  var TOOLS = ['Burp Suite Pro', 'Cobalt Strike', 'BloodHound', 'Mimikatz', 'Nmap', 'Metasploit', 'CrackMapExec', 'Rubeus', 'Impacket', 'Responder', 'Hashcat', 'John the Ripper', 'ffuf', 'Nuclei', 'SQLMap', 'Gobuster', 'Certipy', 'SharpHound', 'Evil-WinRM', 'Ligolo-ng'];
  var pending = [], qTimer = null;
  function aL(h, c) { var d = document.createElement('div'); d.className = 't-line' + (c ? ' ' + c : '') + (h.indexOf('██') > -1 || h.indexOf('╚═════╝') > -1 ? ' t-art' : ''); d.innerHTML = h; out.appendChild(d); out.scrollTop = out.scrollHeight; }
  // Timed output (boot, scan, exploit, hack). A new command first flushes whatever is still queued,
  // so lines from two commands never interleave.
  function flush() { if (qTimer) { clearTimeout(qTimer); qTimer = null; } while (pending.length) { var l = pending.shift(); aL(l.h, l.c); } }
  function aLs(a, dl) {
    flush();
    if (reduced) { a.forEach(function (l) { aL(l.h, l.c); }); return; }
    pending = a.slice();
    (function n() { if (!pending.length) { qTimer = null; return; } var l = pending.shift(); aL(l.h, l.c); qTimer = setTimeout(n, dl || 50); })();
  }
  function pr(c) { aL('<span class="t-red">barod</span><span class="t-dim">@</span><span class="t-cyan">redteam</span><span class="t-dim">$</span> ' + esc(c)); }
  var boot = [
    { h: '<span class="t-dim">[*]</span> <span class="t-green">Initializing BAROD terminal v3.0...</span>' }, { h: '<span class="t-dim">[*]</span> Loading offensive modules... <span class="t-green">OK</span>' }, { h: '<span class="t-dim">[*]</span> Connecting to C2... <span class="t-green">ESTABLISHED</span>' }, { h: '<span class="t-dim">[*]</span> Loading cert database... <span class="t-gold">7 certs + 3 pro labs loaded</span>' }, { h: '<span class="t-dim">[*]</span> Arming arsenal... <span class="t-red">ARMED</span>' }, { h: '' },
    { h: '<span class="t-red t-bold">  ██████╗  █████╗ ██████╗  ██████╗ ██████╗</span>' },
    { h: '<span class="t-red t-bold">  ██╔══██╗██╔══██╗██╔══██╗██╔═══██╗██╔══██╗</span>' },
    { h: '<span class="t-red t-bold">  ██████╔╝███████║██████╔╝██║   ██║██║  ██║</span>' },
    { h: '<span class="t-red t-bold">  ██╔══██╗██╔══██║██╔══██╗██║   ██║██║  ██║</span>' },
    { h: '<span class="t-red t-bold">  ██████╔╝██║  ██║██║  ██║╚██████╔╝██████╔╝</span>' },
    { h: '<span class="t-red t-bold">  ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚═════╝</span>' },
    { h: '' }, { h: '<span class="t-dim">  Red Team Operator | Abdullrhman Alenezi</span>' }, { h: '<span class="t-dim">  ─────────────────────────────────────────</span>' }, { h: '  Type <span class="t-gold">help</span> to see available commands.' }, { h: '' }];
  var booted = false;
  function doBoot() { if (booted) return; booted = true; aLs(boot, 60); }
  if (reduced || !hasIO) doBoot();
  else {
    var bootIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { doBoot(); bootIO.disconnect(); } }); }, { threshold: 0.15 });
    bootIO.observe($('#terminal'));
  }
  var cmds = {
    help: function () { aL(''); aL('<span class="t-gold t-bold">  ╔══════════════════════════════════════╗</span>'); aL('<span class="t-gold t-bold">  ║       BAROD TERMINAL — COMMANDS      ║</span>'); aL('<span class="t-gold t-bold">  ╚══════════════════════════════════════╝</span>'); aL('');
      aL('  <span class="t-cyan">whoami</span>       <span class="t-dim">│</span> Display operator profile'); aL('  <span class="t-cyan">certs</span>        <span class="t-dim">│</span> List certifications'); aL('  <span class="t-cyan">labs</span>         <span class="t-dim">│</span> HTB Pro Labs'); aL('  <span class="t-cyan">skills</span>       <span class="t-dim">│</span> Show skill matrix'); aL('  <span class="t-cyan">tools</span>        <span class="t-dim">│</span> Offensive arsenal'); aL('  <span class="t-cyan">contact</span>      <span class="t-dim">│</span> Secure channels'); aL('  <span class="t-cyan">motto</span>        <span class="t-dim">│</span> Operator motto'); aL('  <span class="t-cyan">scan</span>         <span class="t-dim">│</span> Nmap port scan simulation'); aL('  <span class="t-cyan">exploit</span>      <span class="t-dim">│</span> AD exploit simulation'); aL('  <span class="t-cyan">hack</span>         <span class="t-dim">│</span> Web app hack simulation'); aL('  <span class="t-cyan">matrix</span>       <span class="t-dim">│</span> Enter the matrix'); aL('  <span class="t-cyan">neofetch</span>     <span class="t-dim">│</span> System info'); aL('  <span class="t-cyan">history</span>      <span class="t-dim">│</span> Command history'); aL('  <span class="t-cyan">date</span>         <span class="t-dim">│</span> Current date/time'); aL('  <span class="t-cyan">clear</span>        <span class="t-dim">│</span> Clear terminal'); aL(''); },
    whoami: function () { aL(''); aL('<span class="t-red t-bold">╔═══════════════════════════════════════╗</span>'); aL('<span class="t-red t-bold">║         OPERATOR PROFILE              ║</span>'); aL('<span class="t-red t-bold">╠═══════════════════════════════════════╣</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Name    :</span> <span class="t-white t-bold">Abdullrhman Alenezi</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Handle  :</span> <span class="t-cyan t-bold">BAROD</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Role    :</span> <span class="t-green">Red Team Operator</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Focus   :</span> <span class="t-white">Offensive Security</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Certs   :</span> <span class="t-gold t-bold">7 Certs + 3 HTB Pro Labs</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Status  :</span> <span class="t-green">● ACTIVE — ARMED</span>'); aL('<span class="t-red">║</span> <span class="t-dim">Threat  :</span> <span class="t-red t-bold">APT-BAROD</span>'); aL('<span class="t-red t-bold">╚═══════════════════════════════════════╝</span>'); aL(''); },
    certs: function () { aL(''); aL('<span class="t-gold t-bold">┌─[ Certification Arsenal — 7 Certs ]</span>'); aL('<span class="t-gold">│</span>'); CERTS.forEach(function (c) { aL('<span class="t-gold">├──</span> <span style="color:' + c.c + '" class="t-bold">' + c.a + '</span> <span class="t-dim">—</span> ' + c.f + ' <span class="t-dim">(' + c.b + ')</span>'); }); aL('<span class="t-gold">│</span>'); aL('<span class="t-gold t-bold">┌─[ HTB Pro Labs — 3 Completed ]</span>'); aL('<span class="t-gold">│</span>'); aL('<span class="t-gold">├──</span> <span style="color:#9fef00" class="t-bold">Zephyr</span> <span class="t-dim">—</span> Pro Lab <span class="t-dim">(40h · 40 CPE)</span>'); aL('<span class="t-gold">├──</span> <span style="color:#9fef00" class="t-bold">Tengu</span> <span class="t-dim">—</span> Mini Pro Lab <span class="t-dim">(10h · 10 CPE)</span>'); aL('<span class="t-gold">├──</span> <span style="color:#9fef00" class="t-bold">P.O.O.</span> <span class="t-dim">—</span> Mini Pro Lab <span class="t-dim">(10h · 10 CPE)</span>'); aL('<span class="t-gold">│</span>'); aL('<span class="t-gold">└─[ All verified ✓ ]</span>'); aL(''); },
    labs: function () { aL(''); aL('<span style="color:#9fef00" class="t-bold">┌─[ HTB Pro Labs — 3 Completed ]</span>'); aL('<span style="color:#9fef00">│</span>'); aL('<span style="color:#9fef00">├──</span> <span style="color:#9fef00" class="t-bold">Zephyr</span> <span class="t-dim">— Pro Lab · 40h · 40 CPE</span>'); aL('<span style="color:#9fef00">│</span>   <span class="t-dim">▸</span> Enumeration, Relay Attacks, Pivoting, SQL Attacks'); aL('<span style="color:#9fef00">│</span>   <span class="t-dim">▸</span> Password Cracking, Privilege Escalation, AD Exploitation'); aL('<span style="color:#9fef00">│</span>'); aL('<span style="color:#9fef00">├──</span> <span style="color:#9fef00" class="t-bold">Tengu</span> <span class="t-dim">— Mini Pro Lab · 10h · 10 CPE</span>'); aL('<span style="color:#9fef00">│</span>   <span class="t-dim">▸</span> AD Attacks, Pivoting, MSSQL &amp; Kerberos Attacks, DPAPI'); aL('<span style="color:#9fef00">│</span>'); aL('<span style="color:#9fef00">├──</span> <span style="color:#9fef00" class="t-bold">P.O.O.</span> <span class="t-dim">— Mini Pro Lab · 10h · 10 CPE</span>'); aL('<span style="color:#9fef00">│</span>   <span class="t-dim">▸</span> AD Enumeration, Lateral Movement, Web App Attacks'); aL('<span style="color:#9fef00">│</span>'); aL('<span style="color:#9fef00">└─[ Total: 60 CPE · 60 Hours ]</span>'); aL(''); },
    skills: function () { aL(''); aL('<span class="t-purple t-bold">┌─[ Skill Matrix ]</span>'); SKILLS.forEach(function (s) { aL('<span class="t-purple">│</span>'); aL('<span class="t-purple">├── <span class="t-bold">' + s.c + '</span></span>'); s.i.forEach(function (it) { aL('<span class="t-purple">│</span>   <span class="t-dim">▸</span> ' + it); }); }); aL('<span class="t-purple">│</span>'); aL('<span class="t-purple">└─[ Matrix loaded ]</span>'); aL(''); },
    tools: function () { aL(''); aL('<span class="t-cyan t-bold">┌─[ Offensive Arsenal ]</span>'); aL('<span class="t-cyan">│</span>'); var r = ''; TOOLS.forEach(function (t, i) { r += '<span class="t-white">' + t + '</span>'; if (i < TOOLS.length - 1) r += '<span class="t-dim"> · </span>'; if ((i + 1) % 4 === 0) { aL('<span class="t-cyan">│</span>  ' + r); r = ''; } }); if (r) aL('<span class="t-cyan">│</span>  ' + r); aL('<span class="t-cyan">│</span>'); aL('<span class="t-cyan">└─[ ' + TOOLS.length + ' tools armed ]</span>'); aL(''); },
    contact: function () { aL(''); aL('<span class="t-green t-bold">┌─[ Secure Channels ]</span>'); aL('<span class="t-green">│</span>'); aL('<span class="t-green">├──</span> <span class="t-dim">LinkedIn:</span>   <span class="t-cyan">linkedin.com/in/abdalrhman-alenezi</span>'); aL('<span class="t-green">├──</span> <span class="t-dim">Instagram:</span>  <span class="t-purple">@barod_q80</span>'); aL('<span class="t-green">├──</span> <span class="t-dim">HackerOne:</span>  <span class="t-white">hackerone.com/barodkw</span>'); aL('<span class="t-green">│</span>'); aL('<span class="t-green">└─[ Channels open ]</span>'); aL(''); },
    motto: function () { aL(''); aL('<span class="t-red t-bold">"Hack the planet. Break the rules. Own the system."</span>'); aL('<span class="t-dim">    — BAROD</span>'); aL(''); },
    scan: function () { aL(''); var ports = [{ p: 21, s: 'FTP', st: 'closed' }, { p: 22, s: 'SSH', st: 'open' }, { p: 53, s: 'DNS', st: 'open' }, { p: 80, s: 'HTTP', st: 'open' }, { p: 88, s: 'Kerberos', st: 'open' }, { p: 135, s: 'MSRPC', st: 'open' }, { p: 389, s: 'LDAP', st: 'open' }, { p: 443, s: 'HTTPS', st: 'open' }, { p: 445, s: 'SMB', st: 'open' }, { p: 3389, s: 'RDP', st: 'filtered' }, { p: 5985, s: 'WinRM', st: 'open' }, { p: 8080, s: 'HTTP-Proxy', st: 'open' }];
      var ls = [{ h: '<span class="t-dim">[*]</span> Starting Nmap 7.94SVN — https://nmap.org' }, { h: '<span class="t-dim">[*]</span> Scanning 10.10.10.100 [65535 ports]...' }, { h: '' }, { h: '<span class="t-cyan t-bold">PORT      STATE      SERVICE      VERSION</span>' }, { h: '<span class="t-dim">──────────────────────────────────────────────</span>' }];
      ports.forEach(function (p) { var sc = p.st === 'open' ? 't-green' : p.st === 'filtered' ? 't-gold' : 't-red'; ls.push({ h: '<span class="t-white">' + String(p.p).padEnd(10) + '</span><span class="' + sc + '">' + p.st.padEnd(11) + '</span><span class="t-dim">' + p.s + '</span>' }); });
      ls.push({ h: '' }); ls.push({ h: '<span class="t-green t-bold">[+] Scan complete — ' + ports.filter(function (p) { return p.st === 'open'; }).length + '/' + ports.length + ' ports open</span>' }); ls.push({ h: '<span class="t-dim">[*] OS Detection: Windows Server 2019 (Domain Controller)</span>' }); ls.push({ h: '' }); aLs(ls, 100); },
    exploit: function () { aL(''); aLs([{ h: '<span class="t-dim">[*]</span> Loading module: <span class="t-cyan">exploit/windows/ad/kerberoast</span>' }, { h: '<span class="t-dim">[*]</span> Target: DC01.corp.local (10.10.10.100)' }, { h: '<span class="t-dim">[*]</span> Payload: <span class="t-purple">windows/x64/meterpreter/reverse_tcp</span>' }, { h: '<span class="t-dim">[*]</span> LHOST: 10.10.14.7 | LPORT: 4444' }, { h: '' }, { h: '<span class="t-gold">[!]</span> Sending exploit...' }, { h: '<span class="t-gold">[!]</span> Kerberoasting SPN accounts...' }, { h: '<span class="t-gold">[!]</span> Cracking TGS tickets...' }, { h: '<span class="t-gold">[!]</span> Dumping NTDS.dit...' }, { h: '' }, { h: '<span class="t-green t-bold">[+] ═══ SUCCESS ═══</span>' }, { h: '<span class="t-green">[+] Meterpreter session 1 opened (10.10.14.7:4444 -&gt; 10.10.10.100:49152)</span>' }, { h: '<span class="t-green">[+] Got NT AUTHORITY\\SYSTEM on DC01</span>' }, { h: '<span class="t-green">[+] Domain Admin: <span class="t-gold t-bold">ACHIEVED</span></span>' }, { h: '' }, { h: '<span class="t-red t-bold">meterpreter &gt; </span><span class="t-white">hashdump</span>' }, { h: '<span class="t-dim">Administrator:500:aad3b435b51404ee:e02bc503339d51f71d913b...</span>' }, { h: '<span class="t-dim">krbtgt:502:aad3b435b51404ee:f3bc61e97fb14d1c3......</span>' }, { h: '' }, { h: '<span class="t-red t-bold">🎯 Target compromised. Full domain takeover.</span>' }, { h: '' }], 130); },
    hack: function () { aL(''); aLs([{ h: '<span class="t-dim">[*]</span> Target: https://app.target.com' }, { h: '<span class="t-dim">[*]</span> Running ffuf directory scan...' }, { h: '<span class="t-green">[+]</span> Found: /api/v1/admin <span class="t-gold">[403]</span>' }, { h: '<span class="t-green">[+]</span> Found: /api/v1/users <span class="t-green">[200]</span>' }, { h: '<span class="t-green">[+]</span> Found: /api/internal/debug <span class="t-red">[500]</span>' }, { h: '' }, { h: '<span class="t-gold">[!]</span> Testing IDOR on /api/v1/users/FUZZ...' }, { h: '<span class="t-green">[+]</span> IDOR confirmed — user data exposed' }, { h: '<span class="t-gold">[!]</span> Testing SQLi on search parameter...' }, { h: '<span class="t-green">[+]</span> Boolean-based blind SQLi confirmed!' }, { h: '<span class="t-gold">[!]</span> Extracting database via sqlmap...' }, { h: '' }, { h: '<span class="t-green t-bold">[+] Database: production_db</span>' }, { h: '<span class="t-green">[+] Tables: users, sessions, api_keys, payments</span>' }, { h: '<span class="t-green">[+] Extracted 15,247 user records</span>' }, { h: '' }, { h: '<span class="t-red t-bold">💀 Web app compromised. Report filed.</span>' }, { h: '' }], 120); },
    matrix: function () { aL(''); var ch = '01アイウエオカキクケコサシスセソ'; for (var i = 0; i < 10; i++) { var r = ''; for (var j = 0; j < 55; j++) r += ch[Math.floor(Math.random() * ch.length)]; aL('<span class="t-green" style="opacity:' + (0.2 + Math.random() * 0.8).toFixed(2) + '">' + r + '</span>'); } aL(''); aL('<span class="t-green t-bold">Follow the white rabbit, BAROD...</span>'); aL('<span class="t-green">The Matrix has you...</span>'); aL(''); },
    neofetch: function () { aL(''); aL('<span class="t-red t-bold">        ▄▄▄▄▄▄▄</span>       <span class="t-red t-bold">barod</span><span class="t-dim">@</span><span class="t-cyan">redteam</span>'); aL('<span class="t-red t-bold">     ▄▀░░░░░░░░▀▄</span>    <span class="t-dim">──────────────────</span>'); aL('<span class="t-red t-bold">    █░░░░░░░░░░░░█</span>   <span class="t-red">OS:</span>       <span class="t-white">Kali Linux 2024.4</span>'); aL('<span class="t-red t-bold">   █░░░░░░░░░░░░░█</span>  <span class="t-red">Host:</span>     <span class="t-white">Red Team Ops</span>'); aL('<span class="t-red t-bold">   █░░░▀░░░░░▀░░░█</span>  <span class="t-red">Kernel:</span>   <span class="t-white">6.8.0-kali-amd64</span>'); aL('<span class="t-red t-bold">   █░░░░░░░░░░░░░█</span>  <span class="t-red">Shell:</span>    <span class="t-white">zsh 5.9</span>'); aL('<span class="t-red t-bold">    █░░░░▄▄░░░░░█</span>   <span class="t-red">Certs:</span>    <span class="t-gold t-bold">7 + 3 HTB Labs</span>'); aL('<span class="t-red t-bold">     ▀▄░░░░░░░▄▀</span>    <span class="t-red">Arsenal:</span>  <span class="t-cyan">' + TOOLS.length + ' tools</span>'); aL('<span class="t-red t-bold">        ▀▀▀▀▀</span>         <span class="t-red">Status:</span>   <span class="t-green t-bold">● HACKING</span>'); aL('                      <span class="t-red">Uptime:</span>   <span class="t-white">24/7/365</span>'); aL(''); aL('                      <span class="t-red">█</span><span class="t-gold">█</span><span class="t-green">█</span><span class="t-cyan">█</span><span class="t-purple">█</span><span class="t-white">█</span><span class="t-dim">█</span>'); aL(''); },
    history: function () { aL(''); if (hist.length === 0) { aL('<span class="t-dim">No commands in history.</span>'); } else { hist.forEach(function (c, i) { aL('<span class="t-dim">' + String(i + 1).padStart(4) + '</span>  ' + esc(c)); }); } aL(''); },
    date: function () { aL(''); aL('<span class="t-white">' + esc(new Date().toString()) + '</span>'); aL(''); },
    clear: function () { if (qTimer) { clearTimeout(qTimer); qTimer = null; } pending = []; out.textContent = ''; }
  };
  function run(raw) {
    var shown = raw.trim(), c = shown.toLowerCase();
    if (!c) return;
    doBoot(); flush();
    hist.push(c); hI = hist.length; pr(shown);
    if (cmds[c]) cmds[c]();
    else if (c === 'sudo' || c.indexOf('sudo ') === 0) { aL('<span class="t-red t-bold">[sudo] You already have root. 😈</span>'); aL(''); }
    else if (c === 'exit' || c === 'quit') { aL('<span class="t-red">Nice try. There is no escape. 🔒</span>'); aL(''); }
    else if (c === 'ls') { aL('<span class="t-cyan">certs/</span>  <span class="t-cyan">tools/</span>  <span class="t-cyan">exploits/</span>  <span class="t-green">profile.md</span>  <span class="t-green">channels.txt</span>  <span class="t-dim">.secrets</span>'); aL(''); }
    else if (c === 'cat .secrets') { aL('<span class="t-gold t-bold">🔐 Access Denied. Some secrets stay buried.</span>'); aL(''); }
    else if (c === 'pwd') { aL('/home/barod/redteam'); aL(''); }
    else if (c === 'uname' || c === 'uname -a') { aL('Linux redteam 6.8.0-kali-amd64 #1 SMP x86_64 GNU/Linux'); aL(''); }
    else if (c === 'id') { aL('uid=0(root) gid=0(root) groups=0(root),27(sudo),1337(elite)'); aL(''); }
    else { aL('<span class="t-red">bash: ' + esc(c) + ': command not found.</span> Type <span class="t-gold">help</span> for available commands.'); aL(''); }
  }
  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { run(inp.value); inp.value = ''; }
    else if (e.key === 'ArrowUp') { if (hI > 0) { hI--; inp.value = hist[hI]; } e.preventDefault(); }
    else if (e.key === 'ArrowDown') { if (hI < hist.length - 1) { hI++; inp.value = hist[hI]; } else { hI = hist.length; inp.value = ''; } e.preventDefault(); }
    else if (e.key === 'Tab') {
      var v = inp.value.trim().toLowerCase();
      if (!v) return; // let Tab move focus when the prompt is empty
      e.preventDefault();
      var all = Object.keys(cmds).concat(['sudo', 'exit', 'ls', 'pwd', 'uname', 'id', 'cat .secrets']);
      var m = all.filter(function (c) { return c.indexOf(v) === 0; });
      if (m.length === 1) inp.value = m[0];
    }
  });
  $$('.term-hint [data-cmd]').forEach(function (b) { b.addEventListener('click', function () { run(b.getAttribute('data-cmd')); }); });
  $('#term').addEventListener('click', function (e) {
    if (e.target.closest('button, a') || (window.getSelection && String(window.getSelection()))) return;
    inp.focus({ preventScroll: true });
  });
  window.BAROD_TERM = { run: run };
})();
