// Root-Service-Worker: deckt die Weiterleitungsseite (index.html) und src/renderer/ im selben Scope ab.
// Die eigentliche Logik liegt zentral in src/renderer/sw.js.
importScripts('src/renderer/sw.js');
