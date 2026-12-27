# Mixzone Social

Postet Transfer-News automatisch auf Instagram [@mixedzone_football](https://www.instagram.com/mixedzone_football/). Läuft als GitHub Action alle 30 Minuten, ohne eigenen Server.

1. Holt die Football-Feeds von BBC Sport, Sky Sports und ESPN (RSS).
2. Schlagzeilen mit Transferwörtern wertet `claude-haiku-5-5` aus: Spieler, Vereine, Ablöse, Stufe. Unklare Meldungen werden verworfen, Texte sind eigene Zusammenfassungen, die Quelle steht auf jeder Grafik.
3. Jede neue Meldung oder neue Stufe als Story, höchstens 2 pro Lauf und 8 pro Tag.
4. Um 12 und 19 Uhr (Wien) ein Karussell mit den 2 bis 6 wichtigsten Transfers der letzten 24 Stunden.
5. Grafiken aus `social-templates/` als JPEG im öffentlichen Supabase-Bucket `social-public`, dann Instagram Graph API.

Der Zustand liegt im Actions-Cache. Ohne Schlüssel läuft der Zeitplan leer.

Secrets unter Settings → Secrets and variables → Actions: `ANTHROPIC_API_KEY`, `META_ACCESS_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`. Variablen: `META_IG_USER_ID`, `SUPABASE_URL`.

Testlauf ohne Posten: Actions → insta-autopilot → Run workflow mit „Dry run“. Lokal: `cd social-autopilot && MIXZONE_DRY=1 MIXZONE_FORCE_ROUNDUP=1 CHROME_PATH=<chrome> deno task run`.
