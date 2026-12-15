/* Explore by topic: a small graph above the full publication list. Each topic is a soft
   bubble and each paper a dot, pulled towards every topic it belongs to, so papers that
   share topics sit where the bubbles overlap, like a Venn diagram. Pointing at a dot names
   the paper and draws its links; clicking a dot jumps to it in the list; clicking a topic
   filters the list to that topic (again to show everything). Each entry in the full list
   names its topics in data-topics. The chosen topic is kept in the address (#topic=llm),
   so a filtered list can be linked. Without JavaScript the section stays hidden. */
(function () {
	var section = document.getElementById('topics');
	var list = document.getElementById('publications');
	if (!section || !list) return;
	var holder = section.querySelector('.topic-graph');
	var status = section.querySelector('.topic-status');
	var entries = Array.prototype.slice.call(list.querySelectorAll('li.pub[data-topics]'));

	// key, label, bubble colour (the site palette)
	var TOPICS = [
		['uncertainty', 'Uncertainty Quantification', '#8fbfc4'],
		['communication', 'Uncertainty Communication', '#f2e3a6'],
		['llm', 'Language Models', '#b4d9c2'],
		['conformal', 'Conformal Prediction', '#6d97b8'],
		['evaluation', 'Evaluation', '#d8e8c4'],
		['society', 'LLMs & Society', '#e8c9b8'],
		['multilingual', 'Multilinguality', '#a9cbd9'],
		['compositionality', 'Compositionality', '#c9d9b0'],
		['interpretability', 'Interpretability', '#dcd3b8'],
		['generalization', 'Generalization', '#b9c9e0']
	];
	var W = 760, H = 460, NS = 'http://www.w3.org/2000/svg';

	function el(name, attrs, parent) {
		var e = document.createElementNS(NS, name);
		for (var k in attrs) e.setAttribute(k, attrs[k]);
		if (parent) parent.appendChild(e);
		return e;
	}

	// ---- the layout ----
	// Topics have fixed places, chosen so topics that share papers overlap; a bubble's
	// size follows its number of papers. Papers are then placed by a small simulation, run
	// once and deterministic: each is pulled to the middle of its own topics, kept inside
	// their bubbles and out of the bubbles of other topics, and kept apart from the others.
	var PLACE = {
		uncertainty: [300, 220], llm: [465, 225], conformal: [383, 128], communication: [388, 330],
		society: [485, 355], multilingual: [382, 232], evaluation: [205, 325],
		generalization: [175, 215], compositionality: [570, 135],
		interpretability: [578, 232]
	};
	var topics = TOPICS.map(function (t) {
		return { key: t[0], label: t[1], name: t[1], colour: t[2], papers: [],
			x: PLACE[t[0]][0], y: PLACE[t[0]][1] };
	});
	var byKey = {};
	topics.forEach(function (t) { byKey[t.key] = t; });

	var papers = entries.map(function (li, i) {
		var yearHeading = li.parentElement.previousElementSibling;
		var p = {
			li: li,
			title: li.querySelector('.pub-title').firstChild.textContent.trim(),
			year: yearHeading ? yearHeading.textContent.trim() : '',
			venue: li.querySelector('.venue') ? li.querySelector('.venue').textContent.trim() : '',
			topics: li.getAttribute('data-topics').split(/\s+/).map(function (k) { return byKey[k]; })
		};
		p.topics.forEach(function (t) { t.papers.push(p); });
		li.id = li.id || 'paper-' + (i + 1);
		return p;
	});
	// area grows with the number of papers, so every paper has about the same room
	topics.forEach(function (t) { t.r = 16 + 22 * Math.sqrt(t.papers.length); });

	// labels sit towards the outer edge of their bubble, away from the crowded middle; the
	// papers are kept clear of them
	topics.forEach(function (t) {
		var dx = t.x - W / 2, dy = t.y - H / 2, d = Math.sqrt(dx * dx + dy * dy) || 1;
		var push = t.r * 0.66;
		t.lx = t.x + dx / d * push;
		t.ly = t.y + dy / d * push;
		// a bubble close to the middle gets its label just under its marker
		if (d < 40) { t.lx = t.x; t.ly = t.y + 22; }
		t.lw = (t.label.length + String(t.papers.length).length + 1) * 6.6 + 14;
	});
	// labels that collide are pushed apart along the shorter overlap; no label covers a marker
	for (var pass = 0; pass < 80; pass++) {
		topics.forEach(function (a) {
			topics.forEach(function (h) {
				var ox = a.lw / 2 + 8 - Math.abs(a.lx - h.x), oy = 19 - Math.abs(a.ly - h.y);
				if (ox > 0 && oy > 0) a.ly += (a.ly < h.y ? -1 : 1) * Math.min(oy, 4);
			});
		});
		for (var i = 0; i < topics.length; i++) {
			for (var j = i + 1; j < topics.length; j++) {
				var a = topics[i], b = topics[j];
				var ox = (a.lw + b.lw) / 2 + 6 - Math.abs(a.lx - b.lx), oy = 26 - Math.abs(a.ly - b.ly);
				if (ox <= 0 || oy <= 0) continue;
				if (oy < ox) { var sy = (a.ly < b.ly ? -1 : 1) * oy / 2; a.ly += sy; b.ly -= sy; }
				else { var sx = (a.lx < b.lx ? -1 : 1) * ox / 2; a.lx += sx; b.lx -= sx; }
			}
		}
	}
	papers.forEach(function (p, i) {
		var x = 0, y = 0;
		p.topics.forEach(function (t) { x += t.x; y += t.y; });
		var a = i * 2.39996;   // golden angle: spreads the starting points without randomness
		p.x = x / p.topics.length + Math.cos(a) * 10;
		p.y = y / p.topics.length + Math.sin(a) * 10;
	});

	for (var step = 0; step < 700; step++) {
		papers.forEach(function (p) {
			var fx = 0, fy = 0;
			var cx = 0, cy = 0;
			p.topics.forEach(function (t) { cx += t.x; cy += t.y; });
			fx += (cx / p.topics.length - p.x) * 0.02;
			fy += (cy / p.topics.length - p.y) * 0.02;
			topics.forEach(function (t) {
				var dx = p.x - t.x, dy = p.y - t.y, d = Math.sqrt(dx * dx + dy * dy) + 0.01;
				var member = p.topics.indexOf(t) !== -1;
				// clear of every topic's marker
				if (d < 16) { fx += dx / d * (16 - d) * 0.4; fy += dy / d * (16 - d) * 0.4; }
				if (member && d > t.r - 12) { fx -= dx / d * (d - t.r + 12) * 0.3; fy -= dy / d * (d - t.r + 12) * 0.3; }
				if (!member && d < t.r + 8) { fx += dx / d * (t.r + 8 - d) * 0.15; fy += dy / d * (t.r + 8 - d) * 0.15; }
			});
			topics.forEach(function (t) {
				var ox = t.lw / 2 + 9 - Math.abs(p.x - t.lx), oy = 19 - Math.abs(p.y - t.ly);
				if (ox > 0 && oy > 0) fy += (p.y < t.ly ? -1 : 1) * Math.min(oy, 6) * 1.2;
			});
			papers.forEach(function (q) {
				if (q === p) return;
				var dx = p.x - q.x, dy = p.y - q.y, d = Math.sqrt(dx * dx + dy * dy) + 0.01;
				if (d < 17) { fx += dx / d * (17 - d) * 0.25; fy += dy / d * (17 - d) * 0.25; }
			});
			p.nx = p.x + Math.max(-4, Math.min(4, fx));
			p.ny = p.y + Math.max(-4, Math.min(4, fy));
		});
		papers.forEach(function (p) { p.x = p.nx; p.y = p.ny; });
	}

	// ---- drawing ----
	section.hidden = false;   // shown first: the labels are measured to fit their backgrounds
	var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': 'Topics and papers' }, holder);
	var gBubbles = el('g', { 'class': 'tg-bubbles' }, svg);
	var gLinks = el('g', { 'class': 'tg-links' }, svg);
	var gTitles = el('g', { 'class': 'tg-titles' }, svg);
	var gHubs = el('g', { 'class': 'tg-hubs' }, svg);
	var gPapers = el('g', { 'class': 'tg-papers' }, svg);
	var gLabels = el('g', { 'class': 'tg-labels' }, svg);

	topics.forEach(function (t) {
		t.bubble = el('circle', { cx: t.x, cy: t.y, r: t.r, fill: t.colour, 'class': 'tg-bubble' }, gBubbles);
		// the topic's own marker, where its links meet: a diamond, unlike the round papers
		t.hub = el('rect', { 'class': 'tg-hub' }, gHubs);
		t.tag = el('g', { 'class': 'tg-topic', tabindex: 0, role: 'button', 'aria-pressed': 'false',
			'aria-label': 'Show only papers on ' + t.name + ' (' + t.papers.length + ')' }, gLabels);
		var text = el('text', { x: t.lx, y: t.ly, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, t.tag);
		text.textContent = t.label;
		var count = el('tspan', { 'class': 'tg-count', dx: 5 }, text);
		count.textContent = t.papers.length;
	});
	papers.forEach(function (p) {
		p.links = p.topics.map(function (t) {
			return el('line', { x1: p.x, y1: p.y, x2: t.x, y2: t.y }, gLinks);
		});
		var short = p.title.split(/[:?]/)[0].split(' ').slice(0, 4).join(' ');
		p.label = el('text', { x: p.x + 7, y: p.y, 'dominant-baseline': 'central', 'class': 'tg-title' }, gTitles);
		p.label.textContent = short + (short.length < p.title.split(/[:?]/)[0].length ? '\u2026' : '');
		p.dot = el('circle', { cx: p.x, cy: p.y, r: 4.5, 'class': 'tg-paper', tabindex: 0, role: 'link',
			'aria-label': p.title + ', ' + [p.venue, p.year].filter(Boolean).join(' ') }, gPapers);
	});
	// each label sits on a small box, fitted to the text (again whenever the zoom changes)
	topics.forEach(function (t) {
		t.box = el('rect', { rx: 4, 'class': 'tg-label-bg' });
		t.tag.insertBefore(t.box, t.tag.firstChild);
	});
	function fitLabels(z) {
		topics.forEach(function (t) {
			var h = 9 / z;
			t.hub.setAttribute('x', t.x - h / 2); t.hub.setAttribute('y', t.y - h / 2);
			t.hub.setAttribute('width', h); t.hub.setAttribute('height', h);
			t.hub.setAttribute('transform', 'translate(' + (t.dx || 0) + ' ' + (t.dy || 0) + ') rotate(45 ' + t.x + ' ' + t.y + ')');
			var b = t.tag.querySelector('text').getBBox();
			t.box.setAttribute('x', b.x - 6 / z); t.box.setAttribute('y', b.y - 2 / z);
			t.box.setAttribute('width', b.width + 12 / z); t.box.setAttribute('height', b.height + 4 / z);
			t.box.setAttribute('rx', 4 / z);
		});
	}

	// ---- behaviour ----
	var active = null;

	function say(text, withReset) {
		status.textContent = text;
		if (withReset) {
			status.appendChild(document.createTextNode(' · '));
			var reset = document.createElement('button');
			reset.type = 'button';
			reset.className = 'topic-reset';
			reset.textContent = 'show all';
			reset.addEventListener('click', function () { choose(null); });
			status.appendChild(reset);
		}
	}

	function restStatus() {
		if (active) say(byKey[active].papers.length + (byKey[active].papers.length === 1 ? ' paper' : ' papers') + ' on ' + byKey[active].name, true);
		else say('');
	}

	function apply(key) {
		active = key;
		entries.forEach(function (li) {
			li.hidden = !!key && li.getAttribute('data-topics').split(/\s+/).indexOf(key) === -1;
		});
		// a year heading goes when its list has nothing left to show
		list.querySelectorAll('ul').forEach(function (ul) {
			if (!ul.querySelector('li.pub')) return;
			var empty = !ul.querySelector('li.pub:not([hidden])');
			ul.hidden = empty;
			var h = ul.previousElementSibling;
			if (h && h.tagName === 'H3') h.hidden = empty;
		});
		svg.classList.toggle('is-filtered', !!key);
		topics.forEach(function (t) {
			var on = t.key === key;
			t.tag.setAttribute('aria-pressed', on ? 'true' : 'false');
			t.bubble.classList.toggle('is-on', on);
			t.hub.classList.toggle('is-on', on);
		});
		papers.forEach(function (p) {
			p.dot.classList.toggle('is-on', !!key && p.topics.indexOf(byKey[key]) !== -1);
		});
		restStatus();
	}

	function choose(key) {
		apply(key);
		history.replaceState(null, '', location.pathname + location.search + (key ? '#topic=' + key : ''));
	}

	// a topic label pops up while its topic, or one of its papers, is pointed at
	function popLabel(t, on) {
		t.tag.classList.toggle('is-pop', on);
		if (on) gLabels.appendChild(t.tag);   // on top of the other labels
	}

	function focusPaper(p, on) {
		p.links.forEach(function (l) { l.classList.toggle('is-shown', on); });
		p.topics.forEach(function (t) { popLabel(t, on); t.hub.classList.toggle('is-hover', on); });
		p.dot.classList.toggle('is-hover', on);
		p.topics.forEach(function (t) { t.bubble.classList.toggle('is-hover', on); });
		if (on) say(p.title + ' \u2014 ' + [p.venue, p.year].filter(Boolean).join(' '));
		else restStatus();
	}

	function focusTopic(t, on) {
		t.bubble.classList.toggle('is-hover', on);
		t.hub.classList.toggle('is-hover', on);
		popLabel(t, on);
		t.papers.forEach(function (p) {
			p.dot.classList.toggle('is-hover', on);
			p.links.forEach(function (l, i) { if (p.topics[i] === t) l.classList.toggle('is-shown', on); });
		});
	}

	function activate(e, fn) {
		if (e.type === 'click' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
	}

	topics.forEach(function (t) {
		var toggle = function () { choose(active === t.key ? null : t.key); };
		t.tag.addEventListener('click', toggle);
		t.tag.addEventListener('keydown', function (e) { activate(e, toggle); });
		t.bubble.addEventListener('click', toggle);
		t.hub.addEventListener('click', toggle);
		[t.tag, t.bubble, t.hub].forEach(function (n) {
			n.addEventListener('mouseenter', function () { focusTopic(t, true); });
			n.addEventListener('mouseleave', function () { focusTopic(t, false); });
		});
		t.tag.addEventListener('focus', function () { focusTopic(t, true); });
		t.tag.addEventListener('blur', function () { focusTopic(t, false); });
	});

	papers.forEach(function (p) {
		var go = function () {
			if (p.li.hidden) apply(null);
			p.li.scrollIntoView({ behavior: 'smooth', block: 'center' });
			p.li.classList.remove('is-flash');
			void p.li.offsetWidth;
			p.li.classList.add('is-flash');
		};
		p.dot.addEventListener('click', go);
		p.dot.addEventListener('keydown', function (e) { activate(e, go); });
		p.dot.addEventListener('mouseenter', function () { focusPaper(p, true); });
		p.dot.addEventListener('mouseleave', function () { focusPaper(p, false); });
		p.dot.addEventListener('focus', function () { focusPaper(p, true); });
		p.dot.addEventListener('blur', function () { focusPaper(p, false); });
	});


	// ---- zoom and pan ----
	// Pinch, or ⌘/Ctrl + scroll, zooms around the pointer; the buttons zoom around the
	// middle; when zoomed in, dragging pans. Plain scrolling still scrolls the page.
	// Zoomed in far enough, short paper titles appear next to the dots.
	var box = (function () {
		var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		topics.forEach(function (t) {
			x0 = Math.min(x0, t.x - t.r, t.lx - t.lw / 2); x1 = Math.max(x1, t.x + t.r, t.lx + t.lw / 2);
			y0 = Math.min(y0, t.y - t.r, t.ly - 12); y1 = Math.max(y1, t.y + t.r, t.ly + 12);
		});
		return { x: x0 - 10, y: y0 - 10, w: x1 - x0 + 20, h: y1 - y0 + 20 };
	})();
	var vb = { x: box.x, y: box.y, w: box.w, h: box.h };    // the view shown
	var goal = { x: box.x, y: box.y, w: box.w, h: box.h };  // the view it is gliding to
	var MAX = 5, frame = null;

	function clamp(v) {
		v.x = Math.max(box.x, Math.min(box.x + box.w - v.w, v.x));
		v.y = Math.max(box.y, Math.min(box.y + box.h - v.h, v.y));
	}

	// buttons and the scroll wheel set a goal; the view eases towards it each frame
	function glide() {
		var done = true;
		['x', 'y', 'w', 'h'].forEach(function (k) {
			var d = goal[k] - vb[k];
			if (Math.abs(d) > 0.05) { vb[k] += d * 0.22; done = false; } else vb[k] = goal[k];
		});
		setView();
		frame = done ? null : requestAnimationFrame(glide);
	}
	function glideTo() {
		clamp(goal);
		if (still) { vb = { x: goal.x, y: goal.y, w: goal.w, h: goal.h }; setView(); return; }
		if (!frame) frame = requestAnimationFrame(glide);
	}
	// pinch and drag follow the fingers directly
	function jumpTo() {
		clamp(goal);
		if (frame) { cancelAnimationFrame(frame); frame = null; }
		vb = { x: goal.x, y: goal.y, w: goal.w, h: goal.h };
		setView();
	}
	var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

	function setView() {
		var z = box.w / vb.w;
		svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
		svg.classList.toggle('is-zoomed', z > 1.01);
		svg.classList.toggle('show-titles', z >= 1.8);
		holder.style.setProperty('--zoom', z);
		fitLabels(z);
		if (z >= 1.8) placeTitles(z);
	}

	// zoomed in, each title goes right of its dot, else left, else stays hidden: no title
	// overlaps another title, a topic label or another paper's dot
	function placeTitles(z) {
		var taken = topics.map(function (t) { return t.box.getBBox(); });
		var dots = papers.map(function (p) { var r = 6 / z; return { x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r, p: p }; });
		function hits(b) {
			return taken.some(function (o) {
				return b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height;
			});
		}
		papers.forEach(function (p) {
			var placed = false;
			[['start', 7], ['end', -7]].some(function (side) {
				p.label.setAttribute('text-anchor', side[0]);
				p.label.setAttribute('x', p.x + side[1] / z);
				var b = p.label.getBBox();
				if (hits(b) || dots.some(function (d) {
					return d.p !== p && b.x < d.x + d.width && d.x < b.x + b.width && b.y < d.y + d.height && d.y < b.y + b.height;
				})) return false;
				taken.push(b);
				placed = true;
				return true;
			});
			p.label.classList.toggle('is-crowded', !placed);
		});
	}

	// zoom the goal around a point given in graph coordinates
	function zoomAt(cx, cy, factor, direct) {
		var w = Math.max(box.w / MAX, Math.min(box.w, goal.w / factor));
		var f = w / goal.w;
		goal.x = cx - (cx - goal.x) * f;
		goal.y = cy - (cy - goal.y) * f;
		goal.w = w;
		goal.h = w * box.h / box.w;
		if (direct) jumpTo(); else glideTo();
	}

	function toSvg(clientX, clientY) {
		var m = svg.getScreenCTM().inverse();
		return { x: m.a * clientX + m.c * clientY + m.e, y: m.b * clientX + m.d * clientY + m.f };
	}

	svg.addEventListener('wheel', function (e) {
		if (!e.ctrlKey && !e.metaKey) return;
		e.preventDefault();
		var p = toSvg(e.clientX, e.clientY);
		// a pinch on a trackpad arrives as many small steps: follow it directly; a mouse
		// wheel arrives in large notches: glide
		zoomAt(p.x, p.y, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01), Math.abs(e.deltaY) < 20);
	}, { passive: false });

	var pointers = {}, drag = null, moved = false, pinch = null;
	svg.addEventListener('pointerdown', function (e) {
		pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
		var ids = Object.keys(pointers);
		if (ids.length === 1) { drag = { x: e.clientX, y: e.clientY, vx: goal.x, vy: goal.y }; moved = false; }
		if (ids.length === 2) {
			var a = pointers[ids[0]], b = pointers[ids[1]];
			pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), w: goal.w };
			drag = null;
		}
	});
	svg.addEventListener('pointermove', function (e) {
		if (!pointers[e.pointerId]) return;
		pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
		var ids = Object.keys(pointers);
		if (pinch && ids.length === 2) {
			var a = pointers[ids[0]], b = pointers[ids[1]];
			var mid = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
			zoomAt(mid.x, mid.y, goal.w / (pinch.w * pinch.d / Math.hypot(a.x - b.x, a.y - b.y)), true);
			moved = true;
			return;
		}
		if (!drag || !svg.classList.contains('is-zoomed')) return;
		var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
		if (!moved && Math.hypot(dx, dy) < 4) return;
		if (!moved) svg.setPointerCapture(e.pointerId);
		moved = true;
		var scale = goal.w / svg.getBoundingClientRect().width;
		goal.x = drag.vx - dx * scale;
		goal.y = drag.vy - dy * scale;
		jumpTo();
	});
	function release(e) {
		delete pointers[e.pointerId];
		if (Object.keys(pointers).length < 2) pinch = null;
		if (!Object.keys(pointers).length) drag = null;
	}
	svg.addEventListener('pointerup', release);
	svg.addEventListener('pointercancel', release);
	// a drag or pinch is not a click on whatever it ended over
	svg.addEventListener('click', function (e) {
		if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; }
	}, true);

	var controls = document.createElement('div');
	controls.className = 'tg-zoom';
	[['+', 'Zoom in', function () { zoomAt(goal.x + goal.w / 2, goal.y + goal.h / 2, 1.6); }],
	 ['\u2212', 'Zoom out', function () { zoomAt(goal.x + goal.w / 2, goal.y + goal.h / 2, 1 / 1.6); }],
	 ['\u21ba', 'Reset zoom', function () { goal = { x: box.x, y: box.y, w: box.w, h: box.h }; glideTo(); }]
	].forEach(function (c) {
		var b = document.createElement('button');
		b.type = 'button'; b.textContent = c[0]; b.title = c[1]; b.setAttribute('aria-label', c[1]);
		b.addEventListener('click', c[2]);
		controls.appendChild(b);
	});
	holder.appendChild(controls);
	setView();

	// ---- a gentle wobble ----
	// Bubbles drift a few pixels on slow, out-of-step cycles and their papers follow, so
	// the graph looks alive and invites a touch. It runs only while the graph is on screen
	// and not for visitors who ask for reduced motion.
	if (!still) {
		topics.forEach(function (t, i) {
			t.ph = i * 1.7; t.sp = 0.00055 + (i % 4) * 0.00011;
		});
		papers.forEach(function (p, i) {
			p.ph = i * 2.3; p.sp = 0.0009 + (i % 5) * 0.00012;
		});
		var running = false, visible = false;
		var tick = function (now) {
			if (!visible || document.hidden) { running = false; return; }
			topics.forEach(function (t) {
				t.dx = Math.sin(now * t.sp + t.ph) * 3;
				t.dy = Math.cos(now * t.sp * 0.8 + t.ph) * 2.4;
				t.bubble.setAttribute('cx', t.x + t.dx);
				t.bubble.setAttribute('cy', t.y + t.dy);
				t.hub.setAttribute('transform', 'translate(' + t.dx + ' ' + t.dy + ') rotate(45 ' + t.x + ' ' + t.y + ')');
			});
			papers.forEach(function (p) {
				var dx = 0, dy = 0;
				p.topics.forEach(function (t) { dx += t.dx; dy += t.dy; });
				dx = dx / p.topics.length + Math.sin(now * p.sp + p.ph) * 1.2;
				dy = dy / p.topics.length + Math.cos(now * p.sp + p.ph) * 1.2;
				p.dot.setAttribute('cx', p.x + dx);
				p.dot.setAttribute('cy', p.y + dy);
				p.label.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
				p.links.forEach(function (l, i) {
					var t = p.topics[i];
					l.setAttribute('x1', p.x + dx); l.setAttribute('y1', p.y + dy);
					l.setAttribute('x2', t.x + t.dx); l.setAttribute('y2', t.y + t.dy);
				});
			});
			requestAnimationFrame(tick);
		};
		var start = function () {
			if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(tick); }
		};
		if ('IntersectionObserver' in window) {
			new IntersectionObserver(function (es) { visible = es[0].isIntersecting; start(); }).observe(svg);
		} else { visible = true; start(); }
		document.addEventListener('visibilitychange', start);
	}

	var m = location.hash.match(/^#topic=([a-z]+)$/);
	if (m && byKey[m[1]]) apply(m[1]);
})();
