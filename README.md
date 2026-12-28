# CineSeek

Mini-système de recherche d'information sur des synopsis de films en anglais. CineSeek compare trois modèles de recherche (booléen strict, booléen flou et vectoriel), explique chaque score et mesure la qualité des résultats.

Projet réalisé pour le module **Techniques d'indexation et de référencement**.

**Groupe :** Yassine Ben Moussa, Omrane Sassi, Achref Mosbeh, Iheb Zaalani

## Fonctionnalités

- **Search :** requêtes libres ou booléennes (`AND`, `OR`, `NOT`, parenthèses), comparaison des trois modèles, filtres par année et par genre, explication détaillée des scores.
- **Index Lab :** prétraitement étape par étape, dictionnaire, index inversé et matrice documents-termes pour les petits corpus.
- **Evaluate :** précision, rappel, bruit, silence et courbes à 11 points sur Cranfield, ou jugement en direct sur les films. Export en CSV et en PNG (300 DPI).
- **Import :** ajout d'un film depuis un lien ou un identifiant IMDb, ou chargement de fichiers `.txt`.

## Installation

Prérequis : [uv](https://docs.astral.sh/uv/), [Node.js](https://nodejs.org/) (testé avec la version 24) et Git. Le projet utilise Python 3.12, que `uv` peut installer.

```bash
git clone https://github.com/Moussax1/cineseek.git
cd cineseek
uv sync
npm --prefix frontend ci
npm --prefix frontend run build
```

Téléchargez ensuite les données NLTK (mots vides, WordNet, étiqueteur grammatical). Cette étape est nécessaire une seule fois :

```bash
uv run python -c "from pathlib import Path; from scripts.prepare_data import download_nltk_data; download_nltk_data(Path('data/nltk_data'))"
```

Les corpus sont déjà inclus dans le dépôt.

## Lancement

```bash
uv run uvicorn backend.app.main:app --port 8000
```

L'application est disponible sur <http://127.0.0.1:8000>. Le démarrage prend une dizaine de secondes, le temps d'indexer les films. La documentation de l'API se trouve sur <http://127.0.0.1:8000/docs>.

Pour développer l'interface avec rechargement automatique, gardez le serveur actif et lancez dans un second terminal :

```bash
npm --prefix frontend run dev
```

L'interface de développement est alors sur <http://localhost:5173>.

## Exemples de requêtes

| Requête | Modèle conseillé |
| --- | --- |
| `robot stranded planet` | Vectoriel |
| `alien invasion earth` | Vectoriel |
| `heist AND bank NOT comedy` | Flou |
| `dream OR memory NOT horror` | Flou |

Le modèle vectoriel ignore les opérateurs. Avec `NOT`, le booléen strict exclut les documents, tandis que le flou baisse seulement leur score. `NOT` est prioritaire sur `AND`, puis `OR` : utilisez des parenthèses pour exclure un terme de toute la requête, par exemple `(dream OR memory) NOT horror`.

## Modèles

| Modèle | Principe | Classement |
| --- | --- | --- |
| Booléen strict | Le document satisfait ou non l'expression | Non |
| Booléen flou | `AND` = min, `OR` = max, `NOT` = 1 − poids | Oui |
| Vectoriel | Cosinus entre vecteurs TF-IDF, avec idf = log10(N / df) | Oui |

Le prétraitement comprend la mise en minuscules, la suppression des accents et des mots vides, puis la racinisation de Porter (par défaut) ou la lemmatisation WordNet.

## Résultats

Mesures sur les 225 requêtes Cranfield, avec Porter, les 100 premiers résultats et `OR` implicite :

| Modèle | MAP@11 | Précision à 10 | Rappel à 100 |
| --- | ---: | ---: | ---: |
| Vectoriel | 0,308 | 0,235 | 0,751 |
| Booléen flou | 0,133 | 0,111 | 0,613 |
| Booléen strict | 0,011 | 0,010 | 0,117 |

MAP@11 est la moyenne de la précision interpolée à 11 points. Le booléen strict ne classe pas ses résultats, ce qui explique son score. Pour retrouver les valeurs de MAP@11 : onglet **Evaluate**, puis **Cranfield Batch** avec les 225 requêtes.

## Corpus

| Corpus | Contenu | Usage |
| --- | --- | --- |
| `cineseek` | 5 000 synopsis de films (1980 à 2026), plus les films importés | Recherche |
| `cranfield` | 1 400 documents, 225 requêtes, 1 612 jugements de pertinence | Évaluation |
| `td_revision` | 4 documents d'exercice | Vérification des calculs |

Sources : Wikipedia Movie Plots, jeux de données Hugging Face (`Jgmorenof/PLOTS` ou `yashassnadig/wikimovies`) et Cranfield via `ir-datasets`. Le script [`scripts/prepare_data.py`](scripts/prepare_data.py) reconstruit les corpus et remplace les fichiers existants.

## Architecture

```mermaid
flowchart TD
    UI["Interface React 19 : Search, Index Lab, Evaluate"] <-->|HTTP et JSON| API["API FastAPI"]
    API <--> IR["Moteur : prétraitement, index inversé, modèles, évaluation"]
    DATA[("Corpus JSON")] -->|chargement au démarrage| IR
```

```text
backend/app/api/   routes de l'API
backend/app/ir/    prétraitement, index, modèles, évaluation, import IMDb
backend/tests/     tests automatiques
frontend/src/      interface React et TypeScript
data/              corpus
scripts/           préparation des données
docs/              conception et plan d'implémentation
```

## Tests

```bash
uv run pytest
```

La suite compte 54 tests, dont la vérification des calculs vus en TD.
