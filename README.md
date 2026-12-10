# ReQurv plugins

Il catalogo ufficiale dei plugin che ReQurv mantiene e distribuisce per ReQurv One.

Due artefatti, dalla stessa fonte:

| Artefatto | A cosa serve | Chi lo legge |
|---|---|---|
| `catalog/<id>.yaml` | la **voce installabile**: repo, commit pinnato, descrizione, capability | il percorso di install di Hermes (`hermes://plugin/install?catalog=<id>`) |
| `dist/plugins.json` | la **vetrina**: le stesse voci nel formato dell'indice che la Library/Market legge | la pagina Market dell'app |

La fonte di verità è `catalog/`: `dist/plugins.json` è generato, mai scritto a mano.

## Formato di una voce

```yaml
name: requrv-hive            # id, uguale al nome file
repo: https://github.com/CesaTor/phillis_one
sha: <40 hex>                # commit pinnato: nessun aggiornamento a sorpresa
description: >-              # cosa fa, cosa serve, cosa tocca
  ...
maintainer: ReQurv
tier: official               # official | community
category: providers
docs_url: https://...
version: "1.0.0"
platforms: [darwin, win32, linux]
capabilities:
  provides_tools: []
  provides_hooks: []
  provides_middleware: []
  requires_env: [REQURV_HIVE_API_KEY]
```

## Regola di ammissione

Entra solo un plugin che sappiamo **spiegare**: chi lo usa, cosa fa, che permessi tocca, cosa
succede quando manca una credenziale. La descrizione è quella che l'utente legge prima di
installare: se non spiega il rischio, la voce non passa la review.

## Pubblicazione

```sh
node scripts/build-catalog.mjs     # valida catalog/ ed emette dist/
```

GitHub Actions valida a ogni push e pubblica `dist/` su Pages (`/api/plugins.json`).
L'app punta lì tramite `catalog.base_url` (default: questo Pages), così cambiare host o
organizzazione non richiede una build nuova.
