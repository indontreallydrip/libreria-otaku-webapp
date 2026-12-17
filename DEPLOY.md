# Come mettere online Libreria Otaku (web app)

Due pezzi, entrambi gratis, entrambi richiedono un tuo account (non posso
crearli io: servono le tue credenziali). Fallo in quest'ordine: prima il
Worker, poi il sito — il sito ha bisogno dell'URL del Worker per funzionare.

## Parte 1 — Il Worker (il proxy verso MangaWorld)

1. Vai su **https://dash.cloudflare.com/sign-up** e crea un account gratuito
   (basta un'email, nessuna carta di credito richiesta per il piano free).
2. Una volta dentro, nel menu a sinistra vai su **Workers e Pages**.
3. Clicca **Crea applicazione** (o **Create Application**) → scheda
   **Workers** → **Crea Worker** (**Create Worker**).
4. Dagli un nome, per esempio `libreria-otaku-proxy` (il nome finisce
   nell'URL pubblico, tipo `libreria-otaku-proxy.<tuonome>.workers.dev` —
   va benissimo, non serve un dominio tuo).
5. Clicca **Distribuisci** (**Deploy**) per creare lo scheletro, poi
   **Modifica codice** (**Edit code**) per aprire l'editor online.
6. **Cancella tutto** il codice di esempio che trovi già scritto.
7. Apri il file [`webapp/worker/mangaworld-proxy.js`](worker/mangaworld-proxy.js)
   di questo progetto, copia **tutto** il contenuto, e incollalo
   nell'editor di Cloudflare al posto del codice di esempio.
8. Clicca **Distribuisci** (**Deploy**) in alto a destra.
9. Copia l'URL che Cloudflare ti mostra in alto (tipo
   `https://libreria-otaku-proxy.<tuonome>.workers.dev`) — ti serve subito
   dopo.
10. Verifica che funzioni: apri quell'URL nel browser, deve rispondere con
    `{"ok":true,"service":"libreria-otaku-mangaworld-proxy"}`.

## Parte 2 — Collegare il sito al Worker

1. Apri [`webapp/index.html`](index.html) in un editor di testo.
2. Cerca la riga (vicino all'inizio dello `<script>`, cerca "WORKER_URL"):
   ```js
   const WORKER_URL = "https://libreria-otaku-proxy.idontreallydrip.workers.dev";
   ```
3. Sostituisci l'URL con quello vero che hai copiato al passo 9 sopra.
4. Salva.

## Parte 3 — Il sito (GitHub Pages)

Questo repository oggi non ha un "remote" GitHub collegato (l'ho
verificato: `git remote -v` non restituisce nulla). Serve un repository
GitHub tuo, che devi creare tu (serve il tuo account GitHub):

1. Vai su **https://github.com/new**, scegli un nome (es.
   `libreria-otaku-webapp`), lascialo **pubblico** (GitHub Pages gratis
   richiede repository pubblici, a meno di un piano a pagamento — e qui
   budget zero), NON aggiungere README/licenza/gitignore (li ha già
   questo progetto). Clicca **Create repository**.
2. GitHub ti mostra dei comandi: usa quelli con "…or push an existing
   repository from the command line", ma solo per la cartella `webapp/`,
   non per tutto il progetto (contiene anche i tuoi script Python e i
   dati locali, che non servono al sito e non vanno resi pubblici).
   Dal Terminale, dentro `webapp/`:
   ```bash
   cd webapp
   git init
   git add index.html manifest.json icon-192.svg sw.js worker DEPLOY.md
   git commit -m "Prima pubblicazione Libreria Otaku web"
   git branch -M main
   git remote add origin https://github.com/<tuo-utente>/libreria-otaku-webapp.git
   git push -u origin main
   ```
   (Se chiede login, usa il flusso che ti propone GitHub Desktop o il
   browser — niente password in chiaro da terminale, oggi GitHub lo
   blocca comunque.)
3. Su GitHub, nel repository appena creato: **Settings** → **Pages** (nel
   menu a sinistra) → sotto "Build and deployment", **Source**: scegli
   **Deploy from a branch** → **Branch**: `main`, cartella `/ (root)` →
   **Save**.
4. Aspetta un minuto, poi ricarica la pagina Settings → Pages: in alto
   comparirà l'URL pubblico, tipo
   `https://<tuo-utente>.github.io/libreria-otaku-webapp/`.
5. Apri quell'URL su Safari sull'iPhone. Prova una ricerca (es.
   "fullmetal") per verificare che il Worker risponda davvero.
6. Se vuoi un'icona in Home: pulsante Condividi di Safari → **Aggiungi a
   Home**.

## Nota su `webapp/worker/` nel repository pubblico

`webapp/worker/mangaworld-proxy.js` può restare anche nel repository
pubblico: è solo codice, non contiene segreti (il Worker Cloudflare non
chiede API key per questo progetto). Comodo per sapere sempre quale
versione gira davvero su Cloudflare.

## Se MangaWorld rifà la grafica del sito

Prima o poi (come già successo a novembre con Aidoku) MangaWorld potrebbe
cambiare l'HTML e rompere lo scraping. Quando succede: dimmelo, aggiorno
`webapp/worker/mangaworld-proxy.js` con i nuovi selettori, e tu rifai solo
il passo "Modifica codice → incolla → Distribuisci" nella dashboard
Cloudflare (nessun redeploy del sito serve, il sito non cambia).
