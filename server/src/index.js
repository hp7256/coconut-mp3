// ---------------------------------------------------------------
// cocoNut MP3 집계 서버 (Cloudflare Workers + D1)
//
//   POST /v1/ping   프로그램이 하루 한 번 보냄 { id, ver, os }
//   GET  /admin     관리 화면 (설치 수, 오늘 켠 수, 버전별 · 날짜별)
//                   비밀번호: Worker 비밀값 ADMIN_PASSWORD (사용자 이름은 아무거나)
//
// IP 주소는 저장하지 않는다. 나라 이름(KR 같은 두 글자)만 남긴다.
// ---------------------------------------------------------------

const ID_RULE = /^[0-9a-f]{32}$/;
const TEXT_RULE = /^[0-9A-Za-z.\-_ ]{1,40}$/;


// 한국 날짜 (2026-12-07)
function koreaDay(ms) {

    return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);

}


function json(data, status) {

    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });

}


// ---------------------------------------------------------------
// 프로그램이 보내는 알림
// ---------------------------------------------------------------

async function ping(request, env) {

    let body = null;

    try {

        body = await request.json();

    } catch (e) {

        return json({ ok: false, error: 'bad json' }, 400);

    }

    const id = String(body.id || '').toLowerCase();
    const ver = String(body.ver || '');
    const os = String(body.os || '');

    if (!ID_RULE.test(id) || !TEXT_RULE.test(ver) || !TEXT_RULE.test(os)) {

        return json({ ok: false, error: 'bad data' }, 400);

    }

    const day = koreaDay(Date.now());
    const country = String((request.cf && request.cf.country) || '').slice(0, 2);

    // 오늘 처음 온 알림이면 daily 에 한 줄 생기고, 그때만 devices.days 를 1 늘린다
    const fresh = await env.DB.prepare('INSERT OR IGNORE INTO daily (day, id, ver) VALUES (?, ?, ?)')
        .bind(day, id, ver)
        .run();
    const firstToday = fresh.meta && fresh.meta.changes > 0;

    await env.DB.prepare(
        'INSERT INTO devices (id, first_day, last_day, ver, os, country, days) VALUES (?1, ?2, ?2, ?3, ?4, ?5, 1) '
        + 'ON CONFLICT (id) DO UPDATE SET last_day = ?2, ver = ?3, os = ?4, country = ?5, days = days + ?6'
    ).bind(id, day, ver, os, country, firstToday ? 1 : 0).run();

    // 나중에 광고 설정을 여기에 실어 보낸다
    return json({ ok: true });

}


// ---------------------------------------------------------------
// 관리 화면
// ---------------------------------------------------------------

function allowed(request, env) {

    if (!env.ADMIN_PASSWORD) {

        return false;

    }

    const auth = request.headers.get('Authorization') || '';

    if (!auth.startsWith('Basic ')) {

        return false;

    }

    let pair = '';

    try {

        pair = atob(auth.slice(6));

    } catch (e) {

        return false;

    }

    const pass = pair.slice(pair.indexOf(':') + 1);

    return pass === env.ADMIN_PASSWORD;

}


function esc(s) {

    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

}


async function admin(env) {

    const now = Date.now();
    const today = koreaDay(now);
    const d7 = koreaDay(now - 6 * 86400000);
    const d30 = koreaDay(now - 29 * 86400000);
    const one = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).first('n')) || 0;
    const all = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

    const total = await one('SELECT COUNT(*) AS n FROM devices');
    const newToday = await one('SELECT COUNT(*) AS n FROM devices WHERE first_day = ?', today);
    const onToday = await one('SELECT COUNT(*) AS n FROM daily WHERE day = ?', today);
    const on7 = await one('SELECT COUNT(*) AS n FROM devices WHERE last_day >= ?', d7);
    const on30 = await one('SELECT COUNT(*) AS n FROM devices WHERE last_day >= ?', d30);

    const byVer = await all('SELECT ver, COUNT(*) AS n FROM devices WHERE last_day >= ? GROUP BY ver ORDER BY n DESC LIMIT 20', d30);
    const byCountry = await all('SELECT country, COUNT(*) AS n FROM devices GROUP BY country ORDER BY n DESC LIMIT 15');
    const onDays = await all('SELECT day, COUNT(*) AS n FROM daily WHERE day >= ? GROUP BY day', d30);
    const newDays = await all('SELECT first_day AS day, COUNT(*) AS n FROM devices WHERE first_day >= ? GROUP BY first_day', d30);

    const onMap = Object.fromEntries(onDays.map((r) => [r.day, r.n]));
    const newMap = Object.fromEntries(newDays.map((r) => [r.day, r.n]));
    let max = 1;
    const days = [];

    for (let i = 29; i >= 0; i--) {

        const d = koreaDay(now - i * 86400000);

        days.push(d);
        max = Math.max(max, onMap[d] || 0);

    }

    const card = (label, n) => '<div class="card"><div class="n">' + n.toLocaleString() + '</div><div class="l">' + label + '</div></div>';
    const rows = (list, key) => list.map((r) => '<tr><td>' + esc(r[key] || '(모름)') + '</td><td class="r">' + r.n.toLocaleString() + '</td></tr>').join('');
    let bars = '';

    for (const d of days) {

        const n = onMap[d] || 0;
        const h = Math.round(n / max * 120);

        bars += '<div class="bar" title="' + d + '  켠 기기 ' + n + ' · 새 설치 ' + (newMap[d] || 0) + '">'
            + '<span style="height:' + h + 'px"></span><i>' + d.slice(8) + '</i></div>';

    }

    const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8">'
        + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>cocoNut MP3 집계</title><style>'
        + 'body{margin:0;padding:24px 16px;font-family:"Malgun Gothic",sans-serif;background:#f6f1e8;color:#3a2a1c}'
        + 'h1{font-size:20px;margin:0 0 4px}.sub{color:#8a7a6a;font-size:13px;margin-bottom:20px}'
        + '.cards{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:24px}'
        + '.card{background:#fff;border-radius:12px;padding:14px 18px;min-width:120px;box-shadow:0 1px 3px rgba(0,0,0,.08)}'
        + '.n{font-size:28px;font-weight:700}.l{font-size:13px;color:#8a7a6a}'
        + 'h2{font-size:15px;margin:24px 0 8px}.chart{display:flex;align-items:flex-end;gap:3px;height:150px;background:#fff;border-radius:12px;padding:12px;overflow-x:auto}'
        + '.bar{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;flex:1;min-width:14px;height:100%}'
        + '.bar span{display:block;width:100%;background:#b07a45;border-radius:3px 3px 0 0;min-height:1px}.bar i{font-style:normal;font-size:10px;color:#8a7a6a;margin-top:3px}'
        + 'table{background:#fff;border-radius:12px;border-collapse:collapse;min-width:260px}td{padding:6px 14px;border-bottom:1px solid #eee}.r{text-align:right}'
        + '.cols{display:flex;flex-wrap:wrap;gap:24px}'
        + '</style></head><body>'
        + '<h1>cocoNut MP3 설치 집계 (PC)</h1><div class="sub">한국 날짜 ' + today + ' 기준</div>'
        + '<div class="cards">'
        + card('전체 설치', total) + card('오늘 새 설치', newToday) + card('오늘 켠 기기', onToday)
        + card('최근 7일 켠 기기', on7) + card('최근 30일 켠 기기', on30)
        + '</div>'
        + '<h2>날짜별 켠 기기 (최근 30일, 막대에 마우스를 올리면 숫자)</h2><div class="chart">' + bars + '</div>'
        + '<div class="cols"><div><h2>버전별 (최근 30일 켠 기기)</h2><table>' + rows(byVer, 'ver') + '</table></div>'
        + '<div><h2>나라별 (전체)</h2><table>' + rows(byCountry, 'country') + '</table></div></div>'
        + '</body></html>';

    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

}


export default {

    async fetch(request, env) {

        const url = new URL(request.url);

        if (url.pathname === '/v1/ping' && request.method === 'POST') {

            return ping(request, env);

        }

        if (url.pathname === '/admin') {

            if (!allowed(request, env)) {

                return new Response('비밀번호가 필요합니다', {
                    status: 401,
                    headers: { 'WWW-Authenticate': 'Basic realm="cocoNut MP3", charset="UTF-8"' }
                });

            }

            return admin(env);

        }

        return new Response('cocoNut MP3', { status: 200 });

    }

};
