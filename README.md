# Candidate Data Transformer

A deterministic, configurable multi-source candidate data transformer built for the Eightfold Engineering Intern assignment. The application ingests structured recruiter CSV data and unstructured resume PDFs, normalizes candidate information into a canonical profile, intelligently merges records, tracks provenance and confidence, validates the output, and projects configurable JSON without requiring code changes.

---

## Features

- Supports multiple Recruiter CSV files.
- Supports multiple Resume PDF files.
- Runtime configurable output using a single JSON configuration.
- Deterministic candidate matching and merging.
- Canonical candidate profile generation.
- Section-aware resume parsing.
- Data normalization for dates, phones, skills, and locations.
- Confidence scoring for extracted fields.
- Field-level provenance tracking.
- Schema validation using AJV.
- Minimal Web UI and CLI support.

---

# Quick Start

Install dependencies

```bash
npm install
```

### CSV Only

```bash
node cli.js --csv samples/candidates.csv --output output/default_output.json
```

### CSV + Resume

```bash
node cli.js --csv samples/candidates.csv --resume samples/Sai_Venkat_Adada_SDE.pdf --output output/matched.json
```

### Multiple CSVs and Resumes

```bash
node cli.js \
--csv ats.csv \
--csv referrals.csv \
--resume one.pdf \
--resume two.pdf \
--output output/multi.json
```

### Custom Output Configuration

```bash
node cli.js \
--csv samples/candidates.csv \
--config src/config/custom.json \
--output output/custom_output.json
```

### Web UI

```bash
npm start
```

Open

```
http://localhost:3000
```

### Run Tests

```bash
npm test
```

---

# Pipeline

```
Recruiter CSV(s)
Resume PDF(s)
Config JSON

        │
        ▼

Validate Input Files

        │
        ▼

Extract Structured & Unstructured Data

        │
        ▼

Normalize
• Names
• Dates
• Phones
• Skills
• Locations

        │
        ▼

Identity Matching
Email → Phone → Name

        │
        ▼

Merge Candidate Records

        │
        ▼

Generate Canonical Profile

        │
        ▼

Confidence & Provenance

        │
        ▼

Projection Engine

        │
        ▼

Schema Validation

        │
        ▼

Configurable JSON Output
```

---

# Project Structure

```text
cli.js
server.js

public/
    index.html
    script.js
    style.css

src/
    pipeline.js

    parsers/
        csvParser.js
        resumeParser.js

    normalizers/
        phoneNormalizer.js
        skillNormalizer.js
        dateNormalizer.js
        locationNormalizer.js

    merger/
        mergeProfiles.js

    confidence/
        confidence.js

    projection/
        projection.js

    validator/
        validator.js

    config/
        default.json
        custom.json

samples/

tests/

output/
```

---

# Matching Strategy

Candidate matching is intentionally conservative to minimize incorrect merges.

Matching priority:

1. Email (exact match after normalization)
2. Phone Number (exact match after E.164 normalization)
3. Normalized Full Name (used only when stronger identifiers are unavailable)

If multiple sources belong to the same candidate, their information is merged into a single canonical profile.

If stronger identifiers conflict, the records are kept separate to avoid false-positive merges while preserving provenance for later review.

---

# Canonical Candidate Schema

Every candidate is internally represented using a common canonical schema before projection.

```json
{
  "candidate_id": "uuid",
  "full_name": "string",
  "emails": [],
  "phones": [],
  "location": {
    "city": "",
    "region": "",
    "country": ""
  },
  "headline": "",
  "years_experience": 0,
  "skills": [],
  "experience": [],
  "education": [],
  "projects": [],
  "links": {},
  "overall_confidence": 0.0,
  "provenance": []
}
```

---

# Merge Rules

| Field | Rule |
|--------|------|
| Name | Prefer the longest non-empty normalized value |
| Emails | Normalize, merge, remove duplicates |
| Phones | Normalize to E.164, merge, remove duplicates |
| Skills | Normalize aliases, merge unique skills |
| Location | Prefer structured recruiter CSV values when available |
| Experience | Merge unique experience records |
| Education | Normalize institution names, merge equivalent records |
| Projects | Merge unique projects |
| Links | Extract visible URLs and PDF hyperlinks when available |

---

# Normalization

The pipeline standardizes extracted data before merging.

- Dates → `YYYY-MM`
- Phones → E.164 format (`+91XXXXXXXXXX`)
- Country → ISO-3166 (`India → IN`)
- Region → Full State Name (`AP → Andhra Pradesh`)
- Skills → Canonical names (`Node → Node.js`, `JS → JavaScript`)
- Duplicate Skills, Education, Experience, Projects and Links are removed.

---

# Confidence Assignment

Confidence is assigned according to extraction reliability.

**High Confidence**

- Structured CSV values
- Emails
- Phone Numbers

**Medium Confidence**

- Section-aware parsing
- Skill extraction
- Date normalization

**Low Confidence**

- Generated headline
- Derived fields
- Heuristic extraction

An overall confidence score is calculated from all extracted fields.

---

# Configurable Output

A runtime JSON configuration controls the projected output.

The configuration specifies:

- Fields to include
- Field order
- Confidence inclusion
- Provenance inclusion
- Missing value handling

Different output formats can therefore be generated without modifying the application code.

---

# Validation

Validation is performed in two stages.

### Canonical Validation

Ensures the merged candidate follows the internal canonical schema.

### Projection Validation

Ensures the projected output conforms to the runtime configuration.

The validator also generates warnings for:

- Missing identifiers
- Missing provenance
- Low-confidence extraction
- Incomplete candidate profiles

---

# Edge Cases Handled

- Same candidate appears across multiple CSV files and resumes → Merge using Email → Phone → Name.
- Conflicting information across sources → Prefer higher-confidence values while preserving provenance.
- Different representations of the same entity (e.g., MVGR/MVGR College of Engineering, AP/Andhra Pradesh) → Normalize before comparison.
- Missing information (experience, dates, links) → Return `null` or `[]`; never fabricate values.
- Invalid or corrupted files → Skip the file, generate a warning, and continue processing remaining inputs.

---

# Assumptions & Limitations

- Resume parsing is rule-based using section-aware parsing, regular expressions, and normalization dictionaries.
- No external AI or LLM service is required.
- Some PDFs store hyperlinks as annotations rather than visible text; extraction depends on the PDF structure and parser capabilities.
- Confidence scoring is deterministic.
- Uploaded files are processed in memory and are not stored permanently.

---

# Technologies Used

- Node.js
- Express.js
- JavaScript
- pdf-parse
- csv-parser
- AJV
- Multer

---

# Future Improvements

- OCR support for scanned resumes.
- Multilingual resume parsing.
- AI-assisted information extraction.
- Advanced semantic candidate matching.
- Enhanced PDF layout understanding.

---

# License

Developed as part of the **Eightfold Engineering Intern Assignment**.