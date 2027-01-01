import base64
import glob
import json
import os
"""End-to-end check: serves the app, feeds synthetic takes through Chrome's fake microphone,
and asserts on the verdict the UI shows. Usage: python3 tools/e2e.py <wav_dir> <shots_dir> [models_root]"""
import functools, http.server, sys, threading
from playwright.sync_api import sync_playwright

ROOT = __file__.rsplit('/tools/', 1)[0]
WAVS, SHOTS = sys.argv[1], sys.argv[2]
MODELS = sys.argv[3] if len(sys.argv) > 3 else None
PART, PARTS = (int(v) for v in os.environ.get('E2E_PART', '0/1').split('/'))   # E2E_PART=k/n runs every n-th block, to run n in parallel
PORT = 18765 + 10 * PART
CHROME = os.environ.get('CHROME') or next(c for c in ('/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') if os.path.exists(c))
turn = -1
def my_turn():
    global turn
    turn += 1
    return turn % PARTS == PART

# Chrome's own fake microphone hangs or is refused on macOS, so the take is played into the page
# as a real stream instead; it starts from the beginning at every recording.
def mic(page, wav):
    data = base64.b64encode(open(f'{WAVS}/{wav}.wav', 'rb').read()).decode()
    page.add_init_script("if (navigator.mediaDevices) { window.__mic = '" + data + "'; navigator.mediaDevices.getUserMedia = async () => {"
        "if (window.__micDenied) throw new DOMException('denied', 'NotAllowedError');"
        "const c = (window.__mc ||= new AudioContext()); await c.resume();"
        "const buf = await c.decodeAudioData(Uint8Array.from(atob(window.__mic), (ch) => ch.charCodeAt(0)).buffer), d = c.createMediaStreamDestination(), s = c.createBufferSource();"
        "s.buffer = buf; s.connect(d); s.start(c.currentTime + 0.3); return d.stream; }; }")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

handler = functools.partial(Quiet, directory=ROOT)
http.server.ThreadingHTTPServer.request_queue_size = 128   # the default of 5 drops some of the page's ~100 module requests
srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://localhost:{PORT}/'

CASES = [  # wav, route, expected verdict, expected detected pattern
    ('ja-accent1', '#/ja/b1/0', 'match', '1'),
    ('ja-accent0', '#/ja/b1/0', 'mismatch', '0'),
    ('zh-44', '#/zh/b2/4', 'match', '44'),
    ('en-stress1', '#/en/b1/1', 'match', '1'),
    ('en-rise', '#/en/a1/1', 'match', 'rise'),      # "You're ready?"
    ('en-rise', '#/en/a1/0', 'mismatch', 'rise'),   # "You're ready." must fall
]
failures = []

with sync_playwright() as p:
    if my_turn():
        for wav, route, verdict, detected in CASES:
            b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required'])
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                color_scheme='dark' if wav == 'zh-44' else 'light')
            page = ctx.new_page(); mic(page, wav)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(BASE + route)
            page.wait_for_selector('#rec')
            if wav == 'ja-accent1':
                page.screenshot(path=f'{SHOTS}/practice-before.png')
            page.click('#rec')
            page.wait_for_selector('#result[data-verdict]', timeout=15000)
            got = page.get_attribute('#result', 'data-verdict'), page.get_attribute('#result', 'data-detected')
            text = page.inner_text('#result h2')
            fix = page.locator('.fix-first, .fix li').count()
            units = page.locator('.units li').count(); bad = page.locator('.units li.u-bad').count(); gauge = page.locator('.gauge').count()
            if got[0] == 'mismatch' and page.locator('#contrast').count():
                page.click('#contrast')
            page.evaluate("document.querySelectorAll('details').forEach((d) => { d.open = true; })")
            detail = page.inner_text('.detail').replace('\n', ' | ')
            page.screenshot(path=f"{SHOTS}/{wav}-{route.split('/')[2]}-{route.split('/')[3]}.png", full_page=True)
            ok = got == (verdict, detected) and not errors and (fix >= 2) == (verdict != 'match') and (('/a1/' in route) or (gauge == 1 and units >= 2 and (bad > 0) == (verdict == 'mismatch')))
            print(f"{'PASS' if ok else 'FAIL'} {wav} {route}: verdict={got[0]} detected={got[1]} title={text!r} fix_steps={fix} unit_rows={units} flagged={bad} gauge={gauge}")
            print(f'     {detail}')
            if not ok:
                failures.append((wav, got, errors))
            b.close()

    def launch(wav):
        b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required'])
        page = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
        page.set_default_timeout(15000); mic(page, wav)
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        return b, page, errs

    # First launch asks for one language, remembers it, and the menu switches it later.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE)
        page.wait_for_selector('.lang-pick')
        choices = page.locator('.lang-pick a').count()
        page.screenshot(path=f'{SHOTS}/welcome.png')
        page.click('.lang-pick a[href^="#/zh"]')
        page.wait_for_selector('#begin'); page.click('.bar-back'); page.wait_for_selector('#today')
        first = page.inner_text('#menu summary').strip()
        tabs = page.locator('.lang-tabs').count()
        page.goto('about:blank'); page.goto(BASE)
        page.wait_for_selector('#today')
        remembered = page.inner_text('#menu summary').strip()
        page.click('#menu summary')
        # The open menu is whole at every width: on screen, and not under the side bar.
        whole = []
        for w, h in ((320, 640), (390, 844), (820, 1100), (1100, 788)):
            page.set_viewport_size({'width': w, 'height': h})
            page.wait_for_timeout(600)   # a new width redraws the screen, which closes the menu
            page.evaluate("document.querySelector('#menu').open = true")
            page.screenshot(path=f'{SHOTS}/menu-{w}.png')
            whole.append(page.evaluate("""() => { const m = document.querySelector('.menu-items'), r = m.getBoundingClientRect();
              return [r.left + 4, r.right - 4].every((x) => [r.top + 20, r.bottom - 20].every((y) => m.contains(document.elementFromPoint(x, y)))); }"""))
        page.click('.menu-items a[href="#/en"]')
        page.wait_for_function("document.querySelector('#menu summary')?.textContent.trim() === 'English'")
        page.goto('about:blank'); page.goto(BASE + '#/today/0'); page.goto(BASE)
        page.wait_for_selector('#today')
        switched = page.inner_text('#menu summary').strip()
        ok = choices == 3 and first == '中文' and tabs == 0 and remembered == '中文' and switched == 'English' and all(whole) and not errs
        print(f"{'PASS' if ok else 'FAIL'} language choice: {choices} options on first launch; picked {first}; after reload {remembered}; after menu switch and reload {switched}; menu whole {whole} {errs}")
        if not ok: failures.append(('lang', errs))
        b.close()

    # First run: the check with a native clip as the learner, then the profile and the first lesson.
    if my_turn():
        b, page, errs = launch('voice-en')
        page.goto(BASE); page.click('.lang-pick a[href^="#/en"]'); page.click('#begin')
        for _ in range(4):
            page.click('#hum'); page.click('[data-ear] >> nth=0'); page.click('#go')
        step = lambda n: page.wait_for_function(f"document.querySelector('.step-bar').getAttribute('aria-valuenow') === '{n}'", timeout=20000)
        use = lambda wav: page.evaluate("(x) => { window.__mic = x; }", base64.b64encode(open(f'{WAVS}/{wav}.wav', 'rb').read()).decode())
        use('voice-en05'); page.click('#rec'); page.wait_for_selector('.caution', timeout=20000); asked = page.inner_text('.caution')   # another sentence: asks once more
        use('voice-en'); page.click('#rec'); step(5)
        page.click('#rec'); page.wait_for_function("document.querySelector('.caution') || document.querySelector('.step-bar').getAttribute('aria-valuenow') === '6'", timeout=20000)
        if page.locator('.caution').count(): page.click('#rec'); step(6)
        page.click('#skip'); page.wait_for_selector('#voice .axes')
        levels = {e.get_attribute('data-axis'): e.get_attribute('data-level') for e in page.locator('.axes li').all()}
        page.wait_for_selector('#mine:not([hidden])')
        page.screenshot(path=f'{SHOTS}/voice.png', full_page=True)
        page.goto(BASE + '#/en'); page.wait_for_selector('.hero .melody'); plan = page.get_attribute('#today', 'data-plan')
        ok = 'chưa chắc' in asked and levels['intonation'] == '3' and levels['word'] == '0' and levels['sounds'] == '0' and plan in ('ear', 'sentence') and not errs
        print(f"{'PASS' if ok else 'FAIL'} voice check: levels {levels}, today offers {plan} {errs}")
        if not ok: failures.append(('voice-check', errs))
        b.close()

    # Microphone refused, everything skipped, beginner exit, and storage refused.
    if my_turn():
        b, page, errs = launch('voice-en')
        page.goto(BASE + '#/en/measure'); page.click('#begin')
        for _ in range(4):
            page.click('#hum'); page.click('[data-ear] >> nth=0'); page.click('#go')
        page.evaluate('window.__micDenied = true'); page.click('#rec'); page.wait_for_selector('.caution')
        denied = page.inner_text('.caution'); page.click('#skip'); page.wait_for_selector('#voice .axes')
        unknown = page.get_attribute('.axes li[data-axis=intonation]', 'data-level')
        page.goto(BASE + '#/zh/measure'); page.click('#beginner'); page.wait_for_selector('.lesson')
        page.goto(BASE + '#/zh'); page.wait_for_selector('.hero .melody'); plan = page.get_attribute('#today', 'data-plan')
        ok = 'micro' in denied and unknown == '0' and plan != 'measure' and not errs
        print(f"{'PASS' if ok else 'FAIL'} voice check exits: {denied[:40]!r}, intonation {unknown}, beginner then sees {plan} {errs}")
        if not ok: failures.append(('voice-exits', errs))
        b.close()

    # Sentence practice: the matching take is good and ends the loop.
    if my_turn():
        b, page, errs = launch('voice-en07')
        page.goto(BASE + '#/en/sentence/07'); page.wait_for_selector('#sentence .melody')
        page.click('#rec'); page.wait_for_function("document.getElementById('say-msg')?.dataset.key", timeout=20000)
        key = page.get_attribute('#say-msg', 'data-key'); page.screenshot(path=f'{SHOTS}/sentence.png')
        ok = key == 'good' and page.locator('#next').count() == 1 and '2 ngày' in page.inner_text('.say-change') and not errs
        print(f"{'PASS' if ok else 'FAIL'} sentence practice: {key} {errs}")
        if not ok: failures.append(('sentence-practice', errs))
        b.close()

    # Thirty days on: Hôm nay asks for the check again; afterwards both recordings can be heard side by side.
    if my_turn():
        b, page, errs = launch('voice-en')
        use = lambda wav: page.evaluate("(x) => { window.__mic = x; }", base64.b64encode(open(f'{WAVS}/{wav}.wav', 'rb').read()).decode())
        aria = lambda n: page.wait_for_function(f"document.querySelector('.step-bar')?.getAttribute('aria-valuenow') === '{n}'", timeout=20000)
        def check():
            page.goto(BASE + '#/en/measure'); page.click('#begin')
            for _ in range(4): page.click('#hum'); page.click('[data-ear] >> nth=0'); page.click('#go')
            page.click('#rec'); aria(5); page.click('#skip'); aria(6); page.click('#skip'); page.wait_for_selector('#voice .axes')
        page.goto(BASE + '#/en'); page.wait_for_selector('#today'); check()
        early = page.locator('.change').count()
        # Move that check and its recording 31 days back.
        page.evaluate("""async () => {
            const k = 'kowairo.progress.v1', d = JSON.parse(localStorage[k]), c = d.checks.en[0], was = c.day, t = new Date(); t.setDate(t.getDate() - 31);
            c.day = t.toLocaleDateString('sv'); c.levels.ear = 1; c.ears = [false, false, false, false]; localStorage[k] = JSON.stringify(d);
            const db = await new Promise((ok) => { const r = indexedDB.open('kowairo-takes', 1); r.onsuccess = () => ok(r.result); });
            const s = db.transaction('takes', 'readwrite').objectStore('takes');
            await new Promise((ok) => { s.openCursor().onsuccess = (e) => { const q = e.target.result; if (!q) return ok(); if (q.key.includes(was)) s.put({ ...q.value, key: q.key.replace(was, c.day), day: c.day }); q.continue(); }; });
        }""")
        page.goto('about:blank'); page.goto(BASE + '#/en'); page.wait_for_selector('#today .melody'); plan = page.get_attribute('#today', 'data-plan'); page.screenshot(path=f'{SHOTS}/recheck-today.png')
        check(); page.wait_for_selector('[data-then="0"]:not([hidden])'); page.wait_for_selector('[data-now="0"]:not([hidden])'); page.click('[data-then="0"]')
        text = page.inner_text('.change'); page.screenshot(path=f'{SHOTS}/recheck-voice.png', full_page=True)
        page.goto(BASE + '#/en'); page.wait_for_selector('#today .melody'); after = page.get_attribute('#today', 'data-plan')
        ok = early == 0 and plan == 'recheck' and 'Sau 31 ngày' in text and after != 'recheck' and not errs
        print(f"{'PASS' if ok else 'FAIL'} measuring again: offered {plan}, then {after}; {text!r} {errs}")
        if not ok: failures.append(('recheck', errs))
        b.close()

    # Another reader of the same sentence: a new melody, the same words.
    if my_turn():
        b, page, errs = launch('voice-en07')
        page.goto(BASE + '#/en/sentence/07'); page.wait_for_selector('#sentence .melody')
        line = lambda: page.get_attribute('.mel-line', 'd')
        words = lambda: page.locator('.say-stage text').all_text_contents()
        a, wa = line(), words(); page.click('#voice'); page.wait_for_function("(a) => document.querySelector('.mel-line').getAttribute('d') !== a", arg=a); wb = words()
        page.click('#rec'); page.wait_for_function("document.getElementById('say-msg')?.dataset.key", timeout=20000); key = page.get_attribute('#say-msg', 'data-key')
        ok = wa == wb and key not in ('', 'blocked') and not errs
        print(f"{'PASS' if ok else 'FAIL'} another reader: {len(wb)} words, take judged {key} {errs}")
        if not ok: failures.append(('other-reader', errs))
        b.close()

    # The loop: another sentence is not accepted, then every phrase, then the whole, then before and after.
    if my_turn():
        b, page, errs = launch('voice-en')
        use = lambda wav: page.evaluate("(x) => { window.__mic = x; }", base64.b64encode(open(f'{WAVS}/{wav}.wav', 'rb').read()).decode())
        said = lambda: (page.click('#rec'), page.wait_for_function("document.querySelector('.say-rec')?.dataset.phase === 'idle' && document.getElementById('say-msg')?.dataset.key", timeout=20000), page.get_attribute('#say-msg', 'data-key'))[2]
        page.goto(BASE + '#/en/sentence/07'); page.wait_for_selector('#sentence .melody')
        other = said(); page.screenshot(path=f'{SHOTS}/sentence-first.png')
        page.click('#drill'); n = int(page.get_attribute('.step-bar', 'aria-valuemax')) - 2
        texts, keys = [], []
        for i in range(n):
            page.wait_for_function(f"document.querySelector('.step-bar').getAttribute('aria-valuenow') === '{i + 1}'")
            texts.append(' '.join(page.locator('.say-stage text').all_text_contents()))
            use(f'voice-en07-{i}'); keys.append(said())
            page.screenshot(path=f'{SHOTS}/sentence-phrase{i}.png')
            page.click('#on')
        use('voice-en07'); last = said(); page.screenshot(path=f'{SHOTS}/sentence-done.png')
        after = page.inner_text('.say-change')
        page.goto(BASE + '#/en'); page.wait_for_selector('.hero .melody'); offered = page.get_attribute('#hero-go', 'href')
        ok = other != 'good' and n == 3 and texts[0] == 'This became common practice,' and keys == ['good'] * 3 and last == 'good' and '2 ngày' in after and '/07' not in (offered or '') and not errs
        print(f"{'PASS' if ok else 'FAIL'} sentence loop: first {other}, phrases {texts} {keys}, whole {last}, {after!r}, today offers {offered} {errs}")
        if not ok: failures.append(('sentence-loop', errs))
        b.close()

        # Ear training in all three languages, and the corrective steps for each.
        for route in ['#/ja/b1/1', '#/zh/i1/2', '#/en/i1/0']:
            b, page, errs = launch('ja-accent1')
            page.goto(BASE + route)
            page.click('#ear')
            page.wait_for_selector('[data-ear-id]')
            labels = [x.strip() for x in page.locator('[data-ear-id]').all_inner_texts()]
            hidden = page.evaluate("getComputedStyle(document.querySelector('.word > :first-child')).visibility === 'hidden' && getComputedStyle(document.querySelector('.staff')).visibility === 'hidden'")
            hum_off = page.is_disabled('#hum')
            page.click('[data-ear-id] >> nth=0')
            page.wait_for_selector('#result[data-ear]')
            shown = page.evaluate("getComputedStyle(document.querySelector('.word > :first-child')).visibility === 'visible'")
            outcome = page.get_attribute('#result', 'data-ear'); note = page.inner_text('#result .hint')
            page.screenshot(path=f"{SHOTS}/ear-{route.split('/')[1]}.png")
            page.click('#ear-next'); page.wait_for_selector('#result:not([data-ear])')
            page.click('#ear-stop')
            ok = len(labels) == 3 and len(set(labels)) == 3 and outcome in ('right', 'wrong') and '1 lượt' in note and hidden and hum_off and shown and not errs
            print(f"{'PASS' if ok else 'FAIL'} ear training {route}: choices {labels}; answer was {outcome}; hidden while asking {hidden}, melody locked {hum_off}, shown after {shown} {errs}")
            if not ok: failures.append(('ear', route, errs))
            b.close()

    # Native recordings: the play button uses the recording, the speaker is credited.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/en/f2/5'); page.wait_for_selector('#tts')   # "bird": long voiced vowel, so the recording has a contour
        label = page.inner_text('#tts'); credit = page.inner_text('.native-credit') if page.locator('.native-credit').count() else ''
        page.evaluate("() => { window.__played = []; const P = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); return P.call(this); }; }")
        page.click('#tts'); page.wait_for_timeout(500)
        played = page.evaluate('window.__played')
        # After a take: the native contour is on the chart, and replay plays the recording, then the take.
        page.click('#rec'); page.wait_for_selector('#result[data-verdict]', timeout=30000)
        page.wait_for_function("document.querySelector('.key-native') && !document.querySelector('.key-native').hidden", timeout=15000)
        page.evaluate("() => { window.__played.length = 0; const S = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__played.push('take-buffer'); return S.apply(this, a); }; }")
        page.click('#replay'); page.wait_for_timeout(2500)
        again = page.evaluate('window.__played')
        page.screenshot(path=f'{SHOTS}/native-compare.png', full_page=True)
        ok = 'Giọng thật' in label and 'CC' in credit and played and played[0].endswith('.mp3') and len(again) >= 2 and again[0].endswith('.mp3') and again[1] == 'take-buffer' and not errs
        print(f"{'PASS' if ok else 'FAIL'} native recording: button {label!r}, credit {credit!r}, played {played}, replay order {[a[-12:] for a in again]} {errs}")
        if not ok: failures.append(('native', errs))
        b.close()

    # Shadowing library: a bundled native clip loads with its text and translation.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/ja'); page.wait_for_selector('#today'); page.goto(BASE + '#/shadow'); page.wait_for_selector('[data-lib]')
        n = page.locator('[data-lib]').count(); page.click('[data-lib] >> nth=0'); page.wait_for_selector('.ref-text', timeout=30000)
        text = page.inner_text('.ref-text'); phrases = page.locator('[data-sel]').count()
        page.screenshot(path=f'{SHOTS}/shadow-library.png', full_page=True)
        ok = n == 24 and len(text) > 5 and phrases >= 1 and not errs
        print(f"{'PASS' if ok else 'FAIL'} shadowing library: {n} clips, loaded {text[:30]!r} as {phrases} phrase(s) {errs}")
        if not ok: failures.append(('library', errs))
        b.close()

    # Hands-free: say, gap for the learner, say again, next item. The device voice is faked.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.add_init_script("""Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'ja-JP', name: 'test' }], speak: (u) => { (window.__said ||= []).push(u.text); setTimeout(() => u.onend && u.onend(), 150); }, cancel() {}, addEventListener() {} } });""")
        page.goto(BASE + '#/ja'); page.wait_for_selector('#today'); page.goto(BASE + '#/handsfree'); page.wait_for_selector('#hf-toggle')
        page.click('#hf-toggle')
        page.wait_for_selector('.hf-step[data-step=you]', timeout=5000)
        page.wait_for_function("document.querySelector('.bar span:last-child').textContent.startsWith('2/')", timeout=15000)
        said = page.evaluate('window.__said || []')                 # empty when the first items have native recordings
        page.click('#hf-toggle'); stopped = page.inner_text('#hf-toggle')
        ok = (len(said) == 0 or said[0] == said[1]) and stopped == 'Tiếp tục' and not errs
        print(f"{'PASS' if ok else 'FAIL'} hands-free: said {said[:3]}, after stop the button reads {stopped!r} {errs}")
        if not ok: failures.append(('handsfree', errs))
        b.close()

    # Quick check: even sample of skills, then a ranked profile that the home screen keeps.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/ja/check/0')
        page.wait_for_selector('#rec')
        head = page.inner_text('.bar-title'); total = page.inner_text('.bar-pos span')
        page.click('#rec')
        page.wait_for_function("location.hash === '#/ja/check/1'", timeout=20000)
        page.wait_for_selector('#rec'); page.click('#rec')   # same audio on a word with another accent: a miss
        page.wait_for_selector('#result[data-verdict]', timeout=20000)
        page.goto(BASE + '#/ja/check/done')
        page.wait_for_selector('#done .skills')
        rows = [x.replace('\n', ' ') for x in page.locator('#done .skills li').all_inner_texts()]
        page.screenshot(path=f'{SHOTS}/check-done.png')
        page.goto(BASE + '#/ja/voice'); page.wait_for_selector('.profile .skills')
        kept = page.locator('.profile .skills li').count()
        page.screenshot(path=f'{SHOTS}/home-profile.png')
        ok = head.startswith('Kiểm tra nhanh') and total == '1/12' and len(rows) == 2 and kept == 2 and not errs
        print(f"{'PASS' if ok else 'FAIL'} quick check: {total}; profile {rows}; kept on home: {kept} {errs}")
        if not ok: failures.append(('check', errs))
        b.close()

    # Daily session: one tap per item, auto-advance on a correct take, summary and streak at the end.
    if my_turn():
        b, page, errs = launch('en-stress1')
        page.goto(BASE + '#/en')
        card = page.inner_text('.next-list b >> nth=0')
        page.click('.next-list a[href="#/en/today/0"]')
        page.wait_for_selector('#rec')
        total = page.inner_text('.bar-pos span')
        page.goto(BASE + '#/en/today/4')  # after three self-rated entry-level drills and the noun 'record': the verb
        page.wait_for_selector('#rec')
        page.click('#rec')
        page.wait_for_function("location.hash === '#/en/today/5'", timeout=20000)
        page.goto(BASE + '#/en/today/done')
        page.wait_for_selector('#done')
        summary = page.inner_text('#done h1') + ' / ' + page.inner_text('#done')
        page.goto(BASE + '#/en')
        page.wait_for_selector('#today')
        after = page.inner_text('#today')
        page.goto(BASE + '#/en/voice'); page.wait_for_selector('.memory-key')
        marks = (page.locator('.day.on').count(), page.inner_text('.memory-key').replace('\n', ' '))
        page.screenshot(path=f'{SHOTS}/home-today.png', full_page=True)
        page.goto(BASE + '#/en/b1'); page.wait_for_selector('.lesson-items'); dots = page.locator('.lesson-items .mem-known').count() + page.locator('.mem-key .mem-known').count(); page.screenshot(path=f'{SHOTS}/lesson-memory.png')
        page.goto(BASE + '#/en'); page.wait_for_selector('#today')
        ok = card == 'Buổi ôn hôm nay' and total == '1/10' and '1 trên 1' in summary and 'Luyện thêm' in after and '1 ngày' in after and marks[0] == 1 and '1 đã đúng' in marks[1] and dots == 2 and not errs
        print(f"{'PASS' if ok else 'FAIL'} daily session: {total}; auto-advanced after a correct take; {summary} | {after} | days marked {marks[0]}, {marks[1]} {errs}")
        if not ok: failures.append(('today', errs))
        b.close()

    # The Japanese path: a beginner is placed, picks another unit, and goes through its first steps; the next day
    # part is ticked. Then a whole unit test, self-rated, moves the path on to the next unit.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/ja/measure'); page.click('#beginner'); page.wait_for_selector('#place'); first = page.inner_text('#place h1')
        page.click('a[href="#/ja/pick"]'); page.click('#pick a[href="#/ja/place/b1"]'); page.click('#place-go')
        page.wait_for_selector('.path-hero'); page.screenshot(path=f'{SHOTS}/path-home.png', full_page=True)
        page.click('#hero-go'); page.click('#read-done'); page.click('#ear-play')
        for _ in range(8): page.click('[data-ear]:not(:disabled) >> nth=0'); page.click('#ear-go')
        page.click('#ear-over ~ .path-acts a'); page.wait_for_selector('#rec'); page.click('#rec')
        page.wait_for_function("location.hash === '#/ja/b1~say/1'", timeout=20000)
        page.goto(BASE + '#/ja/b1~say/done'); page.wait_for_selector('#done'); done = page.inner_text('#done'); page.screenshot(path=f'{SHOTS}/path-done.png')
        page.click('#done a[href="#/ja"]'); page.wait_for_selector('.path-hero'); ticked = page.locator('.path-today .done').count(); now = page.inner_text('.road .now')
        page.goto(BASE + '#/ja/b1'); page.wait_for_selector('.steps'); step = page.get_attribute('.steps .on', 'data-step'); page.screenshot(path=f'{SHOTS}/path-unit.png', full_page=True)
        ok = first.startswith('Bạn bắt đầu ở Nhập môn') and 'Đã qua 1 trên 25' in done and 'Chưa đúng' not in done and ticked == 1 and 'xong 2 trên 5' in now and step == 'say' and not errs
        print(f"{'PASS' if ok else 'FAIL'} path: {first}; picked b1; read, listened and spoke; parts ticked {ticked}; {now!r}; next step {step} {errs}")
        if not ok: failures.append(('path', errs))
        b.close()
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/ja/measure'); page.click('#beginner'); page.click('#place-go'); page.wait_for_selector('.path-hero')
        page.goto(BASE + '#/ja/f1~test/0')
        for n in range(10):
            page.wait_for_function(f"location.hash === '#/ja/f1~test/{n}'", timeout=20000); page.wait_for_selector('#rec[data-phase=idle]'); page.click('#rec')
            page.click('[data-rate=mismatch]' if n < 2 else '[data-rate=match]', timeout=20000)
            if n < 2: page.click('#next')
        page.wait_for_selector('#done'); done = page.inner_text('#done'); page.click('#done .start'); page.wait_for_selector('.steps'); unit = page.evaluate('location.hash')
        page.goto(BASE + '#/ja'); page.wait_for_selector('.path-hero'); title = page.inner_text('.path-hero h1'); marks = page.locator('.road circle.did').count()
        ok = 'Đúng 8 trên 10' in done and unit == '#/ja/f2' and title == 'Các hàng phụ âm' and marks == 1 and not errs
        print(f"{'PASS' if ok else 'FAIL'} path test: {done[:60]!r}; then {unit}, {title}, {marks} unit done {errs}")
        if not ok: failures.append(('path test', errs))
        b.close()

    # Someone with progress from before the path opens Japanese: placed after what they know, and the button works.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        page.goto(BASE + '#/en')
        page.evaluate("""async () => { const { LESSONS } = await import('/src/data/index.js'), s = await import('/src/store.js');
          for (const it of LESSONS.ja.groups.find((g) => g.id === 'b1').items) s.saveAttempt('ja', it.id, 'match', 90); }""")
        page.goto('about:blank'); page.goto(BASE + '#/ja'); place = page.inner_text('#place h1'); page.click('#place-go')
        page.wait_for_selector('.path-hero'); title = page.inner_text('.path-hero h1'); marks = page.locator('.road circle.did').count()
        ok = place == 'Bạn bắt đầu ở Cơ bản, bài 2' and title.startswith('Trường âm') and marks == 1 and not errs
        print(f"{'PASS' if ok else 'FAIL'} path with earlier progress: {place}; then {title}, {marks} unit done {errs}")
        if not ok: failures.append(('path upgrade', errs))
        b.close()

    # Self-rated sound drill: record, then rate.
    if my_turn():
        b, page, errs = launch('en-stress1')
        page.goto(BASE + '#/en/b2/0')
        page.click('#rec')
        page.wait_for_selector('#result[data-verdict=self]', timeout=15000)
        page.click('[data-rate=match]')
        page.wait_for_selector('#result[data-verdict=match]')
        page.goto(BASE + '#/en/b2')
        page.wait_for_selector('.lesson-items')
        passed = page.locator('.lesson-items .mem-known').count()
        page.screenshot(path=f'{SHOTS}/lesson-en-b2.png', full_page=True)
        ok = passed == 1 and not errs
        print(f"{'PASS' if ok else 'FAIL'} listen drill: self-rating saved, lesson list shows {passed} passed {errs}")
        if not ok: failures.append(('listen', errs))
        b.close()

    # Shadowing: load a reference file, speak phrase 1 in another voice.
    if my_turn():
        b, page, errs = launch('shadow-take')
        page.goto(BASE + '#/shadow')
        page.set_input_files('#shadow-file', f'{WAVS}/shadow-ref.wav')
        page.wait_for_selector('.chips button', timeout=15000)
        chips = page.locator('.chips:not(.steps):not(.playback) button').count()
        rec_locked = page.is_disabled('#rec')
        # Slowed playback must take longer than the phrase itself, and loop mode must keep going until stopped.
        page.click('[data-rate="0.6"]')
        dur = page.evaluate("""async () => { const t = performance.now(); document.getElementById('ref-play').click();
            await new Promise(r => { const iv = setInterval(() => { if (document.querySelector('#ref-play span').textContent === 'Nghe mẫu') { clearInterval(iv); r(); } }, 20); });
            return (performance.now() - t) / 1000; }""")
        page.click('#loop')
        page.click('#ref-play'); page.wait_for_timeout(3200)
        looping = page.inner_text('#ref-play span') == 'Dừng'
        page.click('#ref-play')
        stopped = page.inner_text('#ref-play span') == 'Nghe mẫu'
        page.click('[data-rate="1"]')
        page.click('[data-step="3"]')
        page.click('#rec')
        page.wait_for_selector('#result[data-verdict=compared]', timeout=20000)
        text = page.inner_text('.measures').replace('\n', ' | ')
        page.click('.detail summary') if page.locator('.detail summary').count() else None
        page.screenshot(path=f'{SHOTS}/shadow.png', full_page=True)
        ok = chips == 3 and rec_locked and 2.0 < dur < 3.2 and looping and stopped and 'Khớp với mẫu' in text and not errs
        print(f"{'PASS' if ok else 'FAIL'} shadowing: {chips} phrases; 1.4 s phrase at 0.6x played {dur:.2f} s; loop running={looping} stops={stopped}; {text} {errs}")
        if not ok: failures.append(('shadow', errs))
        b.close()

    # Entry level, level goals and the level-up test.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        for lang, unit in (('ja', 'f2'), ('zh', 'f2'), ('en', 'f1')):
            page.goto(BASE + f'#/{lang}/library')
            page.wait_for_selector('.level-goal')
            goals, tests = page.locator('.level:not(#labs) .level-goal').count(), page.locator('.level-test').count()
            first = page.locator('.level:not(#labs) h2').nth(1).inner_text()
            page.screenshot(path=f'{SHOTS}/levels-{lang}.png', full_page=True)
            page.goto(BASE + f'#/{lang}/{unit}/1')
            page.wait_for_selector('#rec')
            note = page.inner_text('.word-note')
            page.screenshot(path=f'{SHOTS}/foundation-{lang}.png', full_page=True)
            ok = goals == 4 and tests >= 2 and first == 'Nhập môn' and len(note) > 10
            print(f"{'PASS' if ok else 'FAIL'} {lang} levels: goals={goals} tests={tests} first={first!r} note={note[:40]!r}")
            if not ok:
                failures.append(('levels', lang))
        page.goto(BASE + '#/ja/test-beginner/0')
        page.wait_for_selector('#rec')
        title, count = page.inner_text('.bar-title'), page.inner_text('.bar-pos')
        page.click('#rec')
        page.wait_for_selector('.verdict, #result h2', timeout=15000)
        page.screenshot(path=f'{SHOTS}/level-test.png', full_page=True)
        page.goto(BASE + '#/ja/test-beginner/done')
        page.wait_for_selector('#done h1')
        done = page.inner_text('#done')
        page.screenshot(path=f'{SHOTS}/level-test-done.png', full_page=True)
        page.evaluate("""() => { const d = JSON.parse(localStorage.getItem('kowairo.progress.v1'));
            d.levels = { ja: { beginner: { day: '2026-12-01', right: 9, total: 10 } } }; localStorage.setItem('kowairo.progress.v1', JSON.stringify(d)); }""")
        page.goto(BASE + '#/ja/library')
        page.wait_for_selector('.level-test.passed')
        badge = page.inner_text('.level-test.passed')
        page.screenshot(path=f'{SHOTS}/levels-passed.png', full_page=True)
        ok = 'Kiểm tra lên cấp Cơ bản' in title and '1/10' in count and 'trên 10' in done and 'Đã đạt' in badge and '9/10' in badge and not errs
        print(f"{'PASS' if ok else 'FAIL'} level test: title={title!r} pos={count!r} done={done[:60]!r} badge={badge[:50]!r} errors={errs}")
        if not ok:
            failures.append(('level-test',))
        b.close()

    # Sentence drills: emphasis and phrasing screens render, record and give a verdict.
    if my_turn():
        b, page, errs = launch('en-stress1')
        seen = []
        for route in ('#/en/a6/1', '#/ja/a5/1', '#/zh/a5/2'):
            page.goto(BASE + route); page.wait_for_selector('#rec'); page.reload(); page.wait_for_selector('#rec')
            shown = page.inner_text('.word-pattern')
            page.click('#rec')
            page.wait_for_selector('#result h2', timeout=20000)
            seen.append((route, shown[:28], page.inner_text('#result h2')))
            page.screenshot(path=f"{SHOTS}/sentence-{route.split('/')[1]}.png", full_page=True)
        ok = len(seen) == 3 and 'Nhấn' in seen[0][1] and 'Ngắt 1 chỗ' in seen[1][1] and all(t[2] for t in seen) and not errs
        print(f"{'PASS' if ok else 'FAIL'} sentence drills: {seen} {errs}")
        if not ok: failures.append(('sentence', errs))
        b.close()

    # Practice labs from the library: a whole round per lab, the missed words handed on to speaking.
    if my_turn():
        b, page, errs = launch('ja-accent1')
        seen = []
        for lang in ('en', 'ja', 'zh'):
            for which in ('sound', 'beat'):
                page.goto(BASE + f'#/{lang}/library'); page.wait_for_selector(f'#labs a[href="#/lab/{which}"]')
                page.click(f'#labs a[href="#/lab/{which}"]'); page.wait_for_selector('#lab-groups')
                page.click('.lab-start a.start')
                for i in range(10):
                    page.wait_for_selector('.lab-round'); n = int(page.get_attribute('#lab', 'data-answer')); options = page.locator('[data-pick]').count()
                    page.click(f'[data-pick="{n if i else (n + 1) % options}"]')   # the first answer is wrong
                    page.wait_for_selector('.lab-why[data-ok]'); page.click('#lab-next')
                page.wait_for_selector('#lab-result'); right = page.get_attribute('#lab-result', 'data-right')
                page.click('#lab-speak'); page.wait_for_selector('#rec')
                page.goto(BASE + f'#/{lang}/library'); page.wait_for_selector(f'#labs a[href="#/{lang}/lab"]')
                wide = page.evaluate('document.documentElement.scrollWidth')
                seen.append((lang, which, right, wide))
            page.screenshot(path=f'{SHOTS}/library-{lang}.png', full_page=True)
        page.goto(BASE + '#/voice'); page.wait_for_selector('#reading #voice-setup')      # the published address
        page.screenshot(path=f'{SHOTS}/reading.png', full_page=True)
        ok = all(r == '9' and w == 390 for _, _, r, w in seen) and len(seen) == 6 and not errs
        print(f"{'PASS' if ok else 'FAIL'} practice labs: {seen} {errs}")
        if not ok: failures.append(('labs', errs))
        b.close()

    # Free speaking: a delivery report from a real spoken clip. Mouth diagrams. Ear training on sound pairs.
    if my_turn():
        b, page, errs = launch('free-en')
        page.goto(BASE + '#/en/library'); page.wait_for_selector('a[href="#/free"]'); page.click('a[href="#/free"]')
        page.wait_for_selector('#free #rec'); page.reload(); page.wait_for_selector('#free #rec')
        prompt = page.inner_text('.word-main')
        page.click('#rec')
        page.wait_for_selector('#free-report', timeout=40000)
        rows = [(e.get_attribute('class'), e.inner_text().split('\n')[1][:44]) for e in page.locator('.free-rows li').all()]
        head = page.inner_text('#free-report h2')
        page.screenshot(path=f'{SHOTS}/free.png', full_page=True)
        diagrams = {}
        for route in ('#/en/b4/0', '#/zh/f2/8', '#/ja/f2/7'):
            page.goto(BASE + route); page.wait_for_selector('#rec')
            diagrams[route] = page.locator('.mouth svg').count()
            page.screenshot(path=f"{SHOTS}/mouth-{route.split('/')[1]}.png")
        ok = len(rows) == 4 and head and all(v == 1 for v in diagrams.values()) and not errs
        print(f"{'PASS' if ok else 'FAIL'} free speaking: {prompt!r} -> {head!r} {rows}; mouth diagrams {diagrams} {errs}")
        if not ok: failures.append(('free', errs))
        b.close()
        b = p.chromium.launch(executable_path=CHROME)
        page = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        # Headless Chrome has no voices: stand in a silent one so the quiz can run.
        page.add_init_script("""Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'en-US', name: 'test' }], speak: (u) => { window.__said = u.text; }, cancel() {}, addEventListener() {} } });
            window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };""")
        page.goto(BASE + '#/en/b4/0'); page.wait_for_selector('#ear')
        page.click('#ear'); page.wait_for_selector('[data-ear-id]')
        page.wait_for_function('window.__said')
        said = page.evaluate('window.__said'); options = [e.inner_text() for e in page.locator('[data-ear-id]').all()]
        page.locator('[data-ear-id]', has_text=said).first.click()
        page.wait_for_selector('#result[data-ear=right]')
        ok = len(options) == 2 and said in ' '.join(options) and not errs
        print(f"{'PASS' if ok else 'FAIL'} ear training on sounds: said {said!r}, options {options} {errs}")
        if not ok: failures.append(('ear-sounds', errs))
        b.close()

    # Per-sound scoring (needs local copies of the model and runtime: pass their root as a third argument).
    if my_turn():
        if MODELS:
            class Cors(Quiet):
                def end_headers(self):
                    self.send_header('Access-Control-Allow-Origin', '*'); super().end_headers()
            msrv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT + 1), functools.partial(Cors, directory=MODELS))
            threading.Thread(target=msrv.serve_forever, daemon=True).start()
            M = f'http://localhost:{PORT + 1}/'
            Q = f'?ort={M}ort/&hf={M}hf/&g2p={M}g2p/'
            ZH = glob.glob(f'{MODELS}/hf/thangldw/*/resolve/*/model_q4.onnx')   # a models root from before the published Mandarin model has none
            # A native speaker's clip of one app word per language: asked for that word, then for another.
            for lang, wav, mb, right, other in (('ja', 'ja-ashita0', '63', 'i3/7', 'f1/9'), ('en', 'en-word', '197', 'i1/1', 'i1/0'), ('zh', 'zh-word', '241', 'i1/4', 'i1/0')):
                if lang == 'zh' and not ZH: print('SKIP sounds zh: no Mandarin model'); continue
                b, page, errs = launch(wav)
                page.goto(BASE + Q + f'#/{lang}/voice')
                page.wait_for_selector('#sounds-toggle')
                offer = page.inner_text('#sounds-toggle')
                page.click('#sounds-toggle')
                page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
                got = {}
                for name, route in (('right', right), ('other', other)):
                    page.goto(BASE + Q + f'#/{lang}/{route}')
                    page.wait_for_selector('#rec')
                    page.reload(); page.wait_for_selector('#rec')                     # restarts the fake microphone file
                    asked = page.inner_text('.word-main').strip().replace('\n', '')
                    page.click('#rec')
                    page.wait_for_selector('#sounds[data-status=done], #sounds[data-status=short], #sounds[data-status=error]', timeout=90000)
                    got[name] = (asked, [(e.inner_text().split('\n')[0], e.get_attribute('data-verdict')) for e in page.locator('.snd').all()])
                    got[name + '_verdict'] = page.get_attribute('#result', 'data-verdict')
                    got[name + '_pitch'] = page.inner_text('.pitch-note') if page.locator('.pitch-note').count() else ''
                    page.screenshot(path=f'{SHOTS}/sounds-{lang}-{name}.png', full_page=True)
                # English: a native word still gets an occasional 'unclear' (about 4% of native phonemes do), so allow one.
                rv = [v for _, v in got['right'][1]]
                ok = mb in offer and rv and 'wrong' not in rv and rv.count('unclear') <= (1 if lang == 'en' else 0) and sum(v == 'wrong' for _, v in got['other'][1]) >= (2 if lang != 'ja' else 0) and any(v != 'ok' for _, v in got['other'][1]) and not errs
                # Mandarin tones and English stress: the main verdict now comes from the model too.
                if lang == 'zh': ok = ok and got['right_verdict'] == 'match' and got['other_verdict'] != 'match'
                if lang == 'en': ok = ok and got['right_verdict'] == 'match'
                # Sound drills with a known pattern: the pitch line under the chips now comes from the model too.
                if lang == 'ja': ok = ok and 'model' in got['right_pitch']
                print(f"{'PASS' if ok else 'FAIL'} per-sound scoring {lang}: offer={offer!r} right {got['right']} verdict {got['right_verdict']} | other {got['other']} verdict {got['other_verdict']} pitch {got['right_pitch']!r} {errs}")
                if not ok: failures.append(('sounds', lang, errs))
                b.close()
            # The eight words of the voice check, added after the model is on.
            b, page, errs = launch('en-word')
            page.goto(BASE + Q + '#/en/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            page.evaluate("""() => { const d = JSON.parse(localStorage.getItem('kowairo.progress.v1') || '{}'); d.voice = { en: [{ day: '2026-12-01', probe: 1, ears: [], clips: [], words: [], sounds: null, free: null, levels: { intonation: 0, rhythm: 0, word: 0, sounds: 0, ear: 0 } }] }; localStorage.setItem('kowairo.progress.v1', JSON.stringify(d)); }""")
            page.goto(BASE + Q + '#/en/measure/words'); page.wait_for_selector('#rec')
            n = int(page.get_attribute('.step-bar', 'aria-valuemax'))
            for k in range(n):
                page.click('#rec')
                page.wait_for_function(f"!document.querySelector('.step-bar') || +document.querySelector('.step-bar').getAttribute('aria-valuenow') > {k} || document.querySelector('.caution')", timeout=60000)
                if page.locator('.caution').count(): page.click('#skip')
            page.wait_for_selector('#voice'); page.screenshot(path=f'{SHOTS}/voice-words.png', full_page=True)
            text = page.locator('.axes li[data-axis=word]').text_content() if page.locator('.axes').count() else page.inner_text('#voice h1')
            ok = n == 8 and not errs
            print(f"{'PASS' if ok else 'FAIL'} voice check words: {n} words, {text!r} {errs}")
            if not ok: failures.append(('voice-words', errs))
            b.close()
            # The 30-second reading: a voice reads the passage; its score is kept apart from the voice check.
            for lang in ('en', 'ja', 'zh'):
                if lang == 'zh' and not ZH: print('SKIP reading zh: no Mandarin model'); continue
                if not os.path.exists(f'{WAVS}/read-{lang}.wav'): print(f'SKIP reading {lang}: no recording'); continue
                b, page, errs = launch(f'read-{lang}')
                page.goto(BASE + Q + f'#/{lang}/library'); page.click('#labs a[href="#/reading"]')
                page.click('#voice-enable'); page.wait_for_selector('#reading #rec', timeout=180000)
                page.click('#rec'); page.wait_for_selector('#voice-result, #voice-error', timeout=240000)
                score = int(page.get_attribute('#voice-result', 'data-score')) if page.locator('#voice-result').count() else page.inner_text('#voice-error')
                page.screenshot(path=f'{SHOTS}/reading-{lang}.png', full_page=True)
                page.goto(BASE + Q + f'#/{lang}/voice'); page.wait_for_selector('#voice')
                empty = page.locator('.axes').count() == 0
                ok = isinstance(score, int) and score > 60 and empty and not errs
                print(f"{'PASS' if ok else 'FAIL'} reading {lang}: score {score}, voice check untouched {empty} {errs}")
                if not ok: failures.append(('reading', lang, errs))
                b.close()
            # Japanese accent from the model: a native あめを said high-low-low (JSUT phrase_116), asked
            # as 雨が (accent 1, the pattern said) and as 飴が (accent 0, a different pattern).
            b, page, errs = launch('ja-ame-hll')
            page.goto(BASE + Q + '#/ja/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            acc = {}
            for name, route in (('ame', 'b1/3'), ('candy', 'b1/4')):
                page.goto(BASE + Q + '#/ja/' + route); page.wait_for_selector('#rec')
                page.reload(); page.wait_for_selector('#rec')
                page.click('#rec')
                page.wait_for_selector('#sounds[data-status=done], #sounds[data-status=short], #sounds[data-status=error]', timeout=90000)
                acc[name] = (page.get_attribute('#result', 'data-verdict'), 'model' in page.inner_text('#result'))
            ok = acc['ame'] == ('match', True) and acc['candy'][0] != 'match' and acc['candy'][1] and not errs
            print(f"{'PASS' if ok else 'FAIL'} Japanese accent from the model: 雨が {acc['ame']}, 飴が {acc['candy']} {errs}")
            if not ok: failures.append(('ja-accent-model', errs))
            b.close()
            # English free speaking with the model on: a rhythm row measured from the vowels it hears.
            b, page, errs = launch('free-en')
            page.goto(BASE + Q + '#/en/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            page.goto(BASE + Q + '#/free'); page.wait_for_selector('#free #rec'); page.reload(); page.wait_for_selector('#free #rec')
            page.click('#rec'); page.wait_for_selector('#free-report', timeout=40000)
            page.wait_for_selector('#rhythm-pending', state='detached', timeout=180000)
            rhythm = [e.inner_text().replace('\n', ' | ') for e in page.locator('.free-rows li').all() if e.inner_text().startswith('Nhịp')]
            page.screenshot(path=f'{SHOTS}/free-rhythm.png', full_page=True)
            ok = len(rhythm) == 1 and not errs
            print(f"{'PASS' if ok else 'FAIL'} English free speaking rhythm: {rhythm} {errs}")
            if not ok: failures.append(('free-rhythm', errs))
            # On-device transcription of the same take.
            page.evaluate("() => { window.__stall = 0; let t = performance.now(); setInterval(() => { const n = performance.now(); window.__stall = Math.max(window.__stall, n - t); t = n; }, 50); }")
            page.click('#free-asr'); page.wait_for_selector('#free-transcript h3', timeout=600000)
            heard = page.inner_text('#free-transcript p[lang]')
            page.screenshot(path=f'{SHOTS}/free-transcript.png', full_page=True)
            page.wait_for_selector('#free-sounds', timeout=300000)
            scored = page.inner_text('#free-sounds')
            page.screenshot(path=f'{SHOTS}/free-transcript.png', full_page=True)
            stall = page.evaluate('Math.round(__stall)')   # the page must answer taps while the model works
            ok = stall < 2500 and len(heard) > 20 and sum(c.isascii() and c.isalpha() for c in heard) > 15 and scored and not errs
            print(f"{'PASS' if ok else 'FAIL'} free speaking transcript: {heard[:120]!r}; sounds: {scored[:80]!r}; longest stall {stall} ms {errs}")
            if not ok: failures.append(('free-asr', errs))
            b.close()
            # Conversation: Claude is stubbed (no network, no cost). A native あめを is transcribed on the
            # device, sent as text, and scored sound by sound from the reading the stub returns.
            b, page, errs = launch('ja-ame-hll')
            page.add_init_script("localStorage.setItem('kowairo-secret.anthropic-key', 'sk-ant-test')")
            calls = []
            def claude(route):
                body = json.loads(route.request.post_data); calls.append(body)
                first = len(calls) == 1
                if 'speaking coach' in body['system']:
                    rep = {'overall': 'Bạn trả lời được nhưng câu còn cụt.', 'good': ['Phản xạ nhanh.'], 'work_on': ['Thêm động từ vào câu.'], 'phrases': [{'text': '傘を持っていません', 'vi': 'Tôi không mang ô'}, {'text': '雨がやみました', 'vi': 'Mưa tạnh rồi'}, {'text': '晴れています', 'vi': 'Trời nắng'}]}
                    return route.fulfill(status=200, content_type='application/json', body=json.dumps({'content': [{'type': 'text', 'text': json.dumps(rep, ensure_ascii=False)}]}))
                out = {'reply': 'こんにちは。今日はどんな天気ですか。', 'reading': None, 'fix': None, 'translation': 'Xin chào. Hôm nay thời tiết thế nào?'} if first else \
                      {'reply': 'そうですか。傘はありますか。', 'reading': 'あめを', 'fix': {'said': 'あめを', 'better': '雨が降っています', 'why': 'Cần động từ để thành câu.'}, 'translation': 'Vậy à. Bạn có ô không?'}
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'content': [{'type': 'text', 'text': json.dumps(out, ensure_ascii=False)}]}))
            page.route('https://api.anthropic.com/**', claude)
            page.goto(BASE + Q + '#/ja/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            page.goto(BASE + Q + '#/talk'); page.wait_for_selector('[data-scene]')
            page.click('[data-scene=meeting]'); page.wait_for_selector('.talk-ai')
            page.reload(); page.wait_for_selector('[data-scene]')               # restart the fake microphone
            calls.clear()                                                        # this time a scene the learner describes
            page.fill('#scene-own', 'Tôi nói chuyện với đồng nghiệp về thời tiết hôm nay.'); page.click('#scene-form button'); page.wait_for_selector('.talk-ai')
            page.click('#rec')
            page.wait_for_selector('.talk-me .talk-fix', timeout=600000)
            page.wait_for_function("!document.querySelector('.talk-me .hint')", timeout=180000)
            said = page.inner_text('.talk-me p[lang]')
            sent = calls[-1]['messages'][-1]['content'] if len(calls) >= 2 else ''
            chips = page.locator('.talk-me .snd').count() + page.locator('.talk-me .talk-ok').count()
            page.screenshot(path=f'{SHOTS}/talk.png', full_page=True)
            ok = len(calls) == 2 and said and said in sent and 'hiragana' in calls[0]['system'] and 'thời tiết' in calls[0]['system'] and page.locator('.talk-ai').count() == 2 and chips >= 1 and not errs
            print(f"{'PASS' if ok else 'FAIL'} conversation: heard {said!r}, sent {sent!r}, sound chips {chips}, calls {len(calls)} {errs}")
            if not ok: failures.append(('talk', errs))
            # End of the conversation: report from the stub, a correction and a phrase saved for review.
            page.click('#talk-end'); page.wait_for_selector("#talk-report h2:has-text('Cần luyện thêm')", timeout=60000)
            heads = page.locator('#talk-report h2').all_inner_texts()
            for i in range(2):
                page.click('#talk-report [data-keep] >> nth=%d' % i)
            page.wait_for_function("document.querySelectorAll('#talk-report [data-keep]:disabled').length >= 2 && [...document.querySelectorAll('#talk-report [data-keep]:disabled')].every((b) => b.textContent === 'Đã lưu')", timeout=120000)
            kept = page.evaluate("JSON.parse(localStorage.getItem('kowairo.progress.v1')).mine.ja.map((e) => e.text + '=' + e.custom.kana)")
            page.screenshot(path=f'{SHOTS}/talk-report.png', full_page=True)
            ok = 'Cần luyện thêm' in heads and 'Câu đã được sửa' in heads and len(kept) == 2 and len(calls) == 3 and not errs
            print(f"{'PASS' if ok else 'FAIL'} conversation report: sections {heads}, kept for review {kept} {errs}")
            if not ok: failures.append(('talk', errs))
            b.close()
            # Own sentences: the reading comes from on-device g2p in all three languages, and the new
            # item is practised like a course item with per-sound chips.
            b, page, errs = launch('ja-ame-hll')
            mine = {}
            for lang, text in (('ja', '明日は東京へ行きます。'), ('zh', '很高兴认识您。'), ('en', 'Nice to meet you all.')):
                page.goto(BASE + Q + f'#/{lang}/mine'); page.wait_for_selector('#mine-form')
                page.fill('#mine-text', text); page.fill('#mine-vi', 'thử'); page.click('#mine-form button')
                page.wait_for_selector('.mine-list .card', timeout=120000)
                mine[lang] = page.inner_text('.mine-list .card-read')
            stored = page.evaluate("JSON.parse(localStorage.getItem('kowairo.progress.v1')).mine")
            page.goto(BASE + Q + '#/ja/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            page.goto(BASE + Q + '#/ja/mine/0'); page.wait_for_selector('#rec'); page.reload(); page.wait_for_selector('#rec')
            page.click('#rec')
            page.wait_for_selector('#sounds[data-status=done], #sounds[data-status=short], #sounds[data-status=error]', timeout=90000)
            chips = page.locator('#sounds .snd').count(); status = page.get_attribute('#sounds', 'data-status')
            page.screenshot(path=f'{SHOTS}/mine.png', full_page=True)
            # The take is kept (first and latest). Backdate the first one: the screen then offers both.
            page.wait_for_timeout(500)
            kept = page.evaluate("""() => new Promise((res) => { const r = indexedDB.open('kowairo-takes', 1); r.onsuccess = () => { const st = r.result.transaction('takes', 'readwrite').objectStore('takes'); const all = st.getAll(); all.onsuccess = () => { const f = all.result.find((x) => x.key.endsWith('|first')); f.day = '2026-11-01'; st.put(f).onsuccess = () => res(all.result.map((x) => x.key.split('|').pop() + ':' + x.pcm.length)); }; }; })""")
            page.reload(); page.wait_for_selector('#first-take:not([hidden])', timeout=10000)
            first_note = page.inner_text('#first-take')
            ok = (mine['ja'] == 'アシタワトーキョーエイキマス' and mine['zh'].startswith('hěn gāo xìng') and stored['zh'][0]['custom']['pinyin'][:2] == ['hen3', 'gao1']
                  and stored['en'][0]['custom']['phones'][:3] == ['n', 'aɪ', 's'] and status == 'done' and chips >= 1 and len(kept) == 2 and '2026-11-01' in first_note and not errs)
            print(f"{'PASS' if ok else 'FAIL'} own sentences: ja {mine['ja']!r}, zh {mine['zh']!r}, en phones {stored['en'][0]['custom']['phones']}, practice status {status} chips {chips}, takes kept {kept} {errs}")
            if not ok: failures.append(('mine', errs))
            b.close()
            # A Mandarin sentence kept by an older version is read again, with the tones as spoken.
            b, page, errs = launch('ja-ame-hll')
            page.goto(BASE + Q + '#/zh'); page.wait_for_selector('#today')
            page.evaluate("""() => { const d = JSON.parse(localStorage.getItem('kowairo.progress.v1') || '{}'); d.mine = { zh: [{ id: 'M:old', text: '不断地说', vi: 'thử', reading: 'bù duàn dì shuō', custom: { pinyin: ['bu4', 'duan4', 'di4', 'shuo1'] } }] }; localStorage.setItem('kowairo.progress.v1', JSON.stringify(d)); }""")
            page.goto(BASE + Q + '#/zh/mine'); page.reload()
            page.wait_for_function("document.querySelector('.card-read')?.textContent.startsWith('bú')", timeout=60000)
            again = page.inner_text('.card-read'); kept = page.evaluate("JSON.parse(localStorage.getItem('kowairo.progress.v1')).mine.zh[0].custom.pinyin.join(' ')")
            ok = again == 'bú duàn de shuō' and kept == 'bu2 duan4 de5 shuo1' and not errs
            print(f"{'PASS' if ok else 'FAIL'} old Mandarin sentence read again: {again!r}, {kept!r} {errs}")
            if not ok: failures.append(('mine-old', errs))
            b.close()
            # Dictation: typed text is compared with the clip by sound (kana reading for Japanese).
            b, page, errs = launch('ja-accent1')
            page.goto(BASE + Q + '#/ja'); page.wait_for_selector('#today'); page.goto(BASE + Q + '#/dictation'); page.wait_for_selector('#dict-text')
            lib = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio', 'shadow', 'library.json'), encoding='utf-8'))['clips']['ja'][0]
            page.click('#dict-play')
            page.fill('#dict-text', lib['text'][:-6]); page.click('#dict-form button'); page.wait_for_selector('#dict-result', timeout=120000)
            head = page.inner_text('#dict-result h2'); miss = page.locator('.dict-ref .miss').count(); hit = page.locator('.dict-ref .hit').count()
            best = page.evaluate("Object.values(JSON.parse(localStorage.getItem('kowairo.progress.v1')).dictation.ja)[0]")
            page.screenshot(path=f'{SHOTS}/dictation.png', full_page=True)
            ok = miss >= 2 and hit > miss and 0.5 < best < 1 and not errs
            print(f"{'PASS' if ok else 'FAIL'} dictation: {head!r}, heard {hit}, missed {miss}, best {best} {errs}")
            if not ok: failures.append(('dictation', errs))
            b.close()
            # Scripted conversation: no API key, nothing sent; the next line comes after the learner's take.
            b, page, errs = launch('ja-ame-hll')
            sent = []
            page.route('https://api.anthropic.com/**', lambda route: (sent.append(1), route.abort()))
            page.goto(BASE + Q + '#/ja'); page.wait_for_selector('#today'); page.goto(BASE + Q + '#/talk'); page.wait_for_selector('[data-script]')
            page.reload(); page.wait_for_selector('[data-script]')
            page.click('[data-script=restaurant]'); page.wait_for_selector('.talk-ai')
            first = page.inner_text('.talk-ai p[lang]'); hint = page.locator('.talk-ai details').count()
            page.click('#rec'); page.wait_for_function("document.querySelectorAll('.talk-ai').length === 2", timeout=600000)
            page.click('#talk-end'); page.wait_for_selector('#talk-report')
            heard = page.locator('#talk-report .talk-list li').all_inner_texts()
            ok = first.startswith('いらっしゃいませ') and hint == 2 and len(heard) == 1 and heard[0] and not sent and not errs
            print(f"{'PASS' if ok else 'FAIL'} scripted conversation: opens {first[:12]!r}, heard {heard}, API calls {len(sent)} {errs}")
            if not ok: failures.append(('script', errs))
            b.close()
            # Reverse interpreting: Vietnamese prompt, the learner's take is transcribed and compared by sound.
            b, page, errs = launch('free-en')
            page.goto(BASE + Q + '#/en'); page.wait_for_selector('#today'); page.goto(BASE + Q + '#/interpret'); page.wait_for_selector('.interp-vi')
            page.reload(); page.wait_for_selector('.interp-vi')
            vi = page.inner_text('.interp-vi'); page.click('#rec'); page.wait_for_selector('#interp-result', timeout=600000)
            heard = page.inner_text('#interp-result .ref-text >> nth=0'); marks = page.locator('.dict-ref span').count()
            page.screenshot(path=f'{SHOTS}/interpret.png', full_page=True)
            ok = len(vi) > 10 and len(heard) > 10 and marks > 3 and not errs
            print(f"{'PASS' if ok else 'FAIL'} reverse interpreting: prompt {vi[:30]!r}, heard {heard[:40]!r}, compared {marks} words {errs}")
            if not ok: failures.append(('interpret', errs))
            b.close()
            # Imported recording, voice settings and the household board.
            b, page, errs = launch('free-en')
            page.goto(BASE + Q + '#/free'); page.wait_for_selector('#free-file', state='attached')
            page.set_input_files('#free-file', f'{WAVS}/free-en.wav'); page.wait_for_selector('#free-report', timeout=120000)
            rows = page.locator('.free-rows li').count()
            page.goto(BASE + Q + '#/settings'); page.wait_for_selector('.voice-pref')
            page.evaluate("document.querySelector('.voice-pref').open = true")
            page.select_option('#voice-rate', '0.6')
            rate = page.evaluate("JSON.parse(localStorage.getItem('kowairo.voice')).rate")
            board0 = page.locator('.board').count()
            page.evaluate("document.querySelector('.profiles').open = true"); page.fill('#profile-name', 'Mai'); page.click('#profile-form button'); page.wait_for_timeout(500); page.goto(BASE + Q + '#/settings'); page.wait_for_selector('.board', state='attached')
            names = page.locator('.board tbody tr td:first-child').all_inner_texts()
            ok = rows >= 4 and rate == 0.6 and board0 == 0 and sorted(names) == ['Mai', 'Tôi'] and not errs
            print(f"{'PASS' if ok else 'FAIL'} import, voice, board: {rows} report rows from a file, rate {rate}, board {names} {errs}")
            if not ok: failures.append(('import', errs))
            b.close()
            # Goal packs: every sentence gets a reading from on-device g2p and lands in "Câu của tôi".
            b, page, errs = launch('free-en')
            got = {}
            for lang in ('ja', 'zh', 'en'):
                page.goto(BASE + Q + f'#/{lang}/mine'); page.wait_for_selector('[data-pack]')
                for k in range(4):
                    page.click(f'[data-pack] >> nth={k}'); page.wait_for_function(f"document.querySelectorAll('.mine-list .card').length === {6 * (k + 1)}", timeout=180000)
                got[lang] = page.evaluate(f"JSON.parse(localStorage.getItem('kowairo.progress.v1')).mine.{lang}.map((e) => e.text + ' = ' + e.reading)")
                note = page.inner_text('#mine-note')
            for lang in got:
                for line in got[lang]: print('   ', line)
            ok = all(len(v) == 24 for v in got.values()) and '6/6' in note and not errs
            print(f"{'PASS' if ok else 'FAIL'} goal packs: {[len(v) for v in got.values()]} sentences with readings, {note!r} {errs}")
            if not ok: failures.append(('packs', errs))
            b.close()
            # Mini-story: listen, words, a spoken answer is transcribed and checked, then the retelling.
            b, page, errs = launch('free-en')
            page.goto(BASE + Q + '#/en'); page.wait_for_selector('#today'); page.goto(BASE + Q + '#/en/library'); page.click('a[href="#/story"]'); page.wait_for_selector('[data-story]')
            n = page.locator('[data-story]').count(); page.click('[data-story="0"]'); page.wait_for_selector('.story-lines')
            lines = page.locator('.story-lines li').count()
            page.click('#story-vi'); vi = page.locator('.story-lines small').count()
            page.click('[data-step=words]'); words = page.locator('.story-words li').count()
            page.click('[data-step=qa]'); page.wait_for_selector('.story-q'); page.click('#rec'); page.wait_for_selector('.story-a', timeout=600000)
            verdict = page.get_attribute('.story-a', 'data-ok'); heard = page.inner_text('.story-a .hint')
            page.screenshot(path=f'{SHOTS}/story.png', full_page=True)
            page.click('#qa-next'); page.click('#qa-show'); shown = page.get_attribute('.story-a', 'data-ok')
            page.click('[data-step=retell]'); pov = page.locator('.story-lines li').count()
            ok = n >= 2 and lines >= 5 and vi == lines and words >= 5 and verdict == 'false' and len(heard) > 15 and shown == 'null' and pov == lines and not errs
            print(f"{'PASS' if ok else 'FAIL'} mini-story: {n} stories, {lines} lines, {words} words, answer {verdict}, {heard[:40]!r}, pov {pov} {errs}")
            if not ok: failures.append(('story', errs))
            b.close()
            # Explaining flagged sounds: Claude (stubbed) gets the word and the flags as text only.
            b, page, errs = launch('ja-ashita0')
            page.add_init_script("localStorage.setItem('kowairo-secret.anthropic-key', 'sk-ant-test')")
            asked = []
            def coach(route):
                asked.append(json.loads(route.request.post_data))
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'content': [{'type': 'text', 'text': 'あ: Bạn đọc gần giống âm khác.\n\nき: Đầu lưỡi đặt sai chỗ.'}]}))
            page.route('https://api.anthropic.com/**', coach)
            page.goto(BASE + Q + '#/ja/voice'); page.wait_for_selector('#sounds-toggle')
            page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            page.goto(BASE + Q + '#/ja/f1/9'); page.wait_for_selector('#rec'); page.reload(); page.wait_for_selector('#rec')
            page.click('#rec'); page.wait_for_selector('#explain', timeout=90000)
            page.click('#explain'); page.wait_for_selector('.explain p', timeout=30000)
            paras = page.locator('.explain p').count(); body = asked[0]['messages'][0]['content'] if asked else ''
            ok = paras == 2 and len(asked) == 1 and body.startswith('Target:') and 'Flagged sounds' in body and 'Vietnamese' in asked[0]['system'] and not errs
            print(f"{'PASS' if ok else 'FAIL'} explaining flagged sounds: {paras} paragraphs; sent {body[:60]!r} {errs}")
            if not ok: failures.append(('explain', errs))
            b.close()
            # On the path, per-sound scoring decides self-rated items: 明日 said right, and said for 青い.
            b, page, errs = launch('ja-ashita0')
            page.goto(BASE + Q + '#/ja/voice'); page.wait_for_selector('#sounds-toggle'); page.click('#sounds-toggle'); page.wait_for_selector('#sounds-card[data-on=true]', timeout=180000)
            auto = []
            for route in ('#/ja/i3~say/7', '#/ja/f1~say/7'):
                page.goto('about:blank'); page.goto(BASE + Q + route); page.wait_for_selector('#rec'); page.click('#rec')
                page.wait_for_selector('#result[data-verdict=match], #result[data-verdict=mismatch]', timeout=60000); auto.append(page.get_attribute('#result', 'data-verdict'))
            ok = auto == ['match', 'mismatch'] and not errs
            print(f"{'PASS' if ok else 'FAIL'} path, scored by the model: {auto} {errs}")
            if not ok: failures.append(('path model', errs))
            b.close()
            msrv.shutdown()

    # Installability and offline behaviour.
    if my_turn():
        b = p.chromium.launch(executable_path=CHROME)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = ctx.new_page()
        page.goto(BASE)
        page.evaluate('navigator.serviceWorker.ready.then(() => true)')
        page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=10000)
        manifest = page.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json())")
        cached = page.evaluate("caches.keys().then(ks => caches.open(ks[0])).then(c => c.keys()).then(k => k.length)")
        page.screenshot(path=f'{SHOTS}/home.png', full_page=True)
        ctx.set_offline(True)
        page.goto(BASE + '#/zh/i2/0')
        page.reload()
        page.wait_for_selector('#rec', timeout=10000)
        offline_ok = page.inner_text('.word-main').strip() != ''
        page.screenshot(path=f'{SHOTS}/offline-zh.png', full_page=True)
        ctx.set_offline(False)
        page.goto(BASE + '#/ja/a1/1')
        page.wait_for_selector('#rec')
        page.screenshot(path=f'{SHOTS}/ja-ending.png', full_page=True)
        print(f"{'PASS' if offline_ok else 'FAIL'} offline reload renders practice screen; manifest icons={len(manifest['icons'])} display={manifest['display']} cached_entries={cached}")
        if not offline_ok:
            failures.append(('offline',))
        b.close()

srv.shutdown()
sys.exit(1 if failures else 0)
