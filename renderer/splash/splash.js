// 시작 화면: 10가지 중 하나 (번호는 프로그램이 무작위로 정해 준다)

const q = new URLSearchParams(location.search);
const t = Math.min(10, Math.max(1, parseInt(q.get('t'), 10) || 1));
const art = document.getElementById('art');

document.body.className = 't' + t;
document.getElementById('ver').textContent = q.get('v') ? 'Ver ' + q.get('v') : '';


function add(html) {

    art.insertAdjacentHTML('beforeend', html);

}


if (t === 1) {

    add('<div class="cas"><div class="lab">OLD POPS</div><div class="win"></div><div class="reel" style="left:66px"></div><div class="reel" style="right:66px"></div></div>');

} else if (t === 2) {

    add('<div class="vinyl"></div>');

} else if (t === 3) {

    add('<div class="dial"><div class="num"><span>88</span><span>92</span><span>96</span><span>100</span><span>104</span><span>108</span></div><div class="tick"></div><div class="needle"></div></div>');

} else if (t === 4) {

    let bars = '';

    for (let i = 0; i < 14; i++) {

        bars += '<b style="animation-delay:' + (-Math.random()).toFixed(2) + 's;animation-duration:' + (0.5 + Math.random() * 0.7).toFixed(2) + 's"></b>';

    }

    add('<div class="eq">' + bars + '</div>');

} else if (t === 5) {

    add('<div class="vu"><div class="ndl"></div></div>');

} else if (t === 6) {

    add('<div class="sun"></div><div class="sea"></div>');

} else if (t === 7) {

    add('<div class="ns"></div><div class="grid"></div>');

} else if (t === 8) {

    add('<div class="spk"></div>');

} else if (t === 9) {

    add('<div class="paper"><span>OLD POPS</span><em>my favorite songs</em></div>');

} else {

    let d = 'M0 90';

    for (let x = 0; x <= 640; x += 8) {

        d += ' L' + x + ' ' + (90 + Math.sin(x / 640 * Math.PI * 8) * 50 * Math.sin(x / 640 * Math.PI * 2 + 1)).toFixed(1);

    }

    add('<div class="scope"><svg viewBox="0 0 640 180" preserveAspectRatio="none"><path d="' + d + '" fill="none" stroke="#46ff86" stroke-width="3"/></svg></div>');

}


// 클릭하면 바로 넘어가기
document.addEventListener('mousedown', () => window.close());
