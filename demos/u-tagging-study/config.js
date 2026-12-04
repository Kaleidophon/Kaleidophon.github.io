// Leave "" when Flask serves this page. Set to the PythonAnywhere URL if the page is hosted on GitHub Pages.
window.API_BASE = "";
window.THRESHOLD = 0.5;       // confidence >= threshold -> green in the coloring style
window.MAX_WIN = 0.1;        // most a question can win, in pounds, at confidence 100; a point is a thousandth of a pound, so 100 points; app.py reads it from here too
window.NUM_QUESTIONS = 53;   // questions per participant, for the maximum winnings in the onboarding; app.py checks it against the question bank
