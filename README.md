# Vorratswart

Selbst gehostete Vorratsverwaltung für Behälter mit QR-Codes und NFC-Tags.
Vorhandene Zwilling-Fresh-&-Save-Codes funktionieren weiter.

- **Backend:** Node.js 24, Fastify, Kysely, MariaDB
- **Frontend:** Angular 22 als PWA (Kamera-Scanner, Web-NFC)
- **Betrieb:** Docker Compose im Heimnetz hinter deinem Reverse Proxy

Konzept und Designvorschlag: [docs/konzept.html](docs/konzept.html)

## Inbetriebnahme im Home-Lab

1. Konfiguration anlegen und Werte setzen:

   ```bash
   cp .env.example .env
   ```

   Pflicht sind `DB_ROOT_PASSWORD`, `DB_PASSWORD`, `APP_SECRET` (mindestens 32 Zeichen) und
   `PUBLIC_BASE_URL`, also die Adresse über deinen Reverse Proxy, z. B. `https://vorratswart.lan`.
   Diese Adresse wird auf NFC-Tags und Etiketten geschrieben und sollte sich danach nicht mehr ändern.

2. Starten:

   ```bash
   docker compose up -d --build
   ```

   Die Datenbank wird beim Start automatisch migriert.

3. Reverse Proxy auf `http://<docker-host>:8080` zeigen lassen (Port über `APP_PORT`).
   HTTPS ist Pflicht, sonst blockiert Chrome Kamera und NFC. Das Handy muss dem Zertifikat
   vertrauen; bei einer eigenen CA deren Root-Zertifikat auf dem Handy installieren.

4. Auf dem Android-Handy die Adresse in Chrome öffnen und über das Menü
   „Zum Startbildschirm hinzufügen“ wählen.

Zustand prüfen: `GET /api/health`. API-Doku: `/api/docs`.

## Deployment mit Portainer aus dem Git-Repository

Portainer baut die Images direkt auf dem Docker-Host aus dem Repository.

1. Repository in dein privates Git (GitHub, Gitea, GitLab …) pushen. `package-lock.json` muss
   mit eingecheckt sein, `.env` nicht.
2. In Portainer: **Stacks → Add stack → Repository**.
   - Repository URL und Branch (z. B. `refs/heads/main`) eintragen
   - **Authentication** einschalten: Benutzername und ein Access-Token mit Leserecht
   - Compose path: `docker-compose.yml`
3. Unter **Environment variables** die Werte aus `.env.example` setzen, mindestens
   `DB_ROOT_PASSWORD`, `DB_PASSWORD`, `APP_SECRET` und `PUBLIC_BASE_URL`.
   Fehlt einer davon, bricht das Deployment mit einer Meldung ab.
4. **Deploy the stack.** Der erste Build dauert einige Minuten und braucht Internet für npm
   sowie rund 2 GB freien Arbeitsspeicher für den Angular-Build.

Updates: Nach einem Push im Stack **Pull and redeploy** wählen, mit Neubau der Images.
Alternativ unter **GitOps updates** Polling oder einen Webhook einschalten, dann deployt Portainer
neue Commits selbst.

Die Backups landen standardmäßig im Docker-Volume `backups`. Mit `BACKUP_PATH` (absoluter
Pfad auf dem Host) legst du sie stattdessen in einen Ordner, z. B. auf ein NAS. Relative Pfade
funktionieren in Git-Stacks von Portainer nicht.

## Alexa-Einkaufsliste verbinden

Vorratswart führt eine eigene Einkaufsliste. Neue Artikel (von Hand oder beim Ausbuchen mit
„Auf die Einkaufsliste“) werden zusätzlich an die Alexa-Einkaufsliste gesendet, wenn Alexa
verbunden ist. Die Übertragung geht nur in eine Richtung: Abhaken in Vorratswart ändert die
Alexa-Liste nicht.

1. In Portainer `ALEXA_PROXY_HOST` auf die LAN-IP des Docker-Hosts setzen, z. B.
   `192.168.178.20`, und den Stack neu deployen. Port `3456` (`ALEXA_PROXY_PORT`) muss
   im Heimnetz erreichbar sein.
2. In der App **Mehr → Mit Alexa verbinden** tippen und **Bei Amazon anmelden** öffnen.
   Die Seite läuft direkt unter `http://<IP>:3456/`, nicht über den Reverse Proxy.
   Am besten am PC öffnen; auf einem Handy mit installierter Alexa-App klappt die Anmeldung
   manchmal nicht.
3. Bei Amazon anmelden und mit der Authenticator-App bestätigen. Danach zeigt die App
   „verbunden“. Mit **Test senden** prüfst du die Verbindung.

Vorratswart sieht dein Amazon-Passwort nicht. Gespeichert wird nur die Anmeldesitzung,
verschlüsselt mit `APP_SECRET`. Wird `APP_SECRET` geändert, musst du dich neu anmelden.

Die Anbindung nutzt die inoffizielle Bibliothek `alexa-remote2`, weil Amazon keine
öffentliche Schnittstelle für die Einkaufsliste anbietet. Ändert Amazon etwas, kann der
Versand ausfallen. Die Liste in Vorratswart funktioniert trotzdem weiter, und fehlgeschlagene
Artikel lassen sich in der Liste erneut senden.

## Telegram-Benachrichtigungen

Vorratswart schickt dir einmal am Tag eine Nachricht, wenn etwas abgelaufen ist oder in den
nächsten `DUE_SOON_DAYS` Tagen abläuft. Ist nichts fällig, kommt keine Nachricht. Zusätzlich
meldet sich der Bot, wenn die Alexa-Verbindung abbricht.

1. In Telegram `@BotFather` öffnen, `/newbot` senden und Namen sowie Benutzernamen vergeben.
   BotFather schickt dir einen Token.
2. In der App **Mehr → Telegram** den Token einfügen und **Verbinden** tippen.
3. Empfänger wählen. Die App erkennt das nach wenigen Sekunden und der Bot schickt eine Begrüßung.
   - **Nur an mich:** **In Telegram öffnen** tippen und im Bot auf **Starten**.
   - **An eine Gruppe** (ganzer Haushalt): Gruppe vorher in Telegram anlegen, dann
     **Zu einer Gruppe hinzufügen** tippen und die Gruppe auswählen. Alle Mitglieder bekommen
     dieselben Nachrichten; wer keine mehr will, verlässt die Gruppe.
4. Uhrzeit (Standard 8 Uhr, Zeitzone `TIME_ZONE`) und Warnungen in derselben Karte einstellen.
   **Jetzt senden** schickt die aktuelle Übersicht sofort.

Der Token wird verschlüsselt mit `APP_SECRET` gespeichert. Vorratswart braucht dafür nur
ausgehenden Zugriff auf `api.telegram.org`; es muss kein Port freigegeben werden. Verbunden wird
nur der Chat, der den Link aus der App geöffnet hat; fremde Nachrichten an den Bot werden ignoriert.
Der Bot liest danach keine Nachrichten mehr und kennt keine Befehle, er sendet nur. Wer den Bot
nicht in Gruppen nutzt, kann das bei `@BotFather` mit `/setjoingroups` ganz abschalten.
Läuft der Container zur eingestellten Uhrzeit nicht, kommt die Nachricht beim nächsten Start.

## Statistik

Unter **Mehr → Statistik** siehst du für 30 Tage, 3 Monate oder 1 Jahr, wie viele Behälter
aufgegessen oder weggeworfen wurden, die Wegwerfquote, die durchschnittliche Lagerdauer, einen
Wochenverlauf, die meistgenutzten Produkte und wie lange der aktuelle Vorrat beim bisherigen
Verbrauch noch reicht. Die Zahlen werden aus den Buchungen berechnet; rückgängig gemachte
Buchungen zählen nicht.

## Backup und Wiederherstellung

Der Dienst `backup` legt täglich um 3 Uhr (`BACKUP_HOUR`) einen Dump ab und löscht Dumps nach
`BACKUP_RETENTION_DAYS` Tagen. Im Container liegen sie immer unter `/backups`.

Wiederherstellen: Container `app` in Portainer stoppen, dann in der Konsole des
`backup`-Containers:

```bash
ls /backups
gunzip -c /backups/vorratswart-JJJJ-MM-TT_HHMM.sql.gz | MYSQL_PWD="$DB_ROOT_PASSWORD" mariadb -h db -uroot vorratswart
```

Danach `app` wieder starten.

## Entwicklung

Voraussetzungen: Node.js 24 und eine MariaDB (lokal oder per Docker).

```bash
npm install
npm run build -w @vorratswart/shared
npm run dev:server   # API auf :3000, liest ../.env
npm run dev:web      # Angular auf :4200, leitet /api an :3000 weiter
```

Für Kamera und NFC auf dem Handy braucht auch die Entwicklungsumgebung HTTPS.

| Befehl | Zweck |
|---|---|
| `npm run build` | Alles bauen (shared, server, web) |
| `npm test` | Unit-Tests aller Pakete |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript ohne Build |

Integrationstests gegen MariaDB laufen nur, wenn `TEST_DB_HOST` gesetzt ist
(dazu `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, `TEST_DB_NAME`).
Die Testdatenbank wird dabei geleert. In GitHub Actions laufen sie automatisch.

## Aufbau

```
packages/shared/   Gemeinsam für Server und App: Einheiten, Datumslogik, Code-Parser, API-Verträge
server/            Fastify-API als modularer Monolith
  src/core/        Konfiguration, Datenbank, Migrationen, Fehler, Outbox
  src/modules/     locations · products · containers · stock · stats · shopping · settings · health
  src/integrations alexa (über Outbox-Ereignisse angebunden) · telegram (Tagesnachricht, Warnungen)
web/               Angular-PWA
  src/app/core/    API-Clients, Scanner, NFC, Toasts, App-Updates
  src/app/features Seiten je Fachbereich
```

Konventionen für Datenbank, Code und Erweiterungen stehen in [CLAUDE.md](CLAUDE.md).
