// ------------------------------------------------------------------ Novion 1.2.0 (v35): one card per file under a reply.
// A file Novion wrote and then edited five times used to leave six cards. Now each file has one card, where its
// latest change is. (The Arcade menu and tab that lived in this app are gone: the Arcade is its own site.)
var _artCard35 = artCard;
artCard = function (a) { var c = _artCard35(a); try { if (a && a.id) c.setAttribute("data-art35", String(a.id)); } catch (e) {} return c; };
var _renderUi35 = renderUi;
renderUi = function (v, ui) {
  _renderUi35(v, ui);
  try {
    var seen = {}, cards = v.extras.querySelectorAll("[data-art35]");
    for (var i = cards.length - 1; i >= 0; i--) { var k = cards[i].getAttribute("data-art35"); if (seen[k]) cards[i].parentNode.removeChild(cards[i]); else seen[k] = 1; }
  } catch (e) {}
};
