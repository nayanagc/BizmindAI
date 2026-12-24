# BizMind AI
### AI-Powered Business Intelligence and Anomaly Detection Platform for SMEs

**Understand your data. Detect irregularities. Make informed decisions.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Visit%20BizMind%20AI-blue?style=for-the-badge)](https://bizmindai-seven.vercel.app/)
[![GitHub](https://img.shields.io/badge/GitHub-Source%20Code-black?style=for-the-badge&logo=github)](https://github.com/nayanagc/BizmindAI)

## Overview

BizMind AI is a web-based business intelligence platform designed to help Small and Medium-Sized Enterprises (SMEs) organize, analyse and understand their business data.

Businesses often maintain sales records, invoices, purchase details, inventory information and other operational data across multiple spreadsheets and documents. Analysing this scattered information manually makes it difficult to identify trends, detect unusual activities and make informed decisions.

BizMind AI addresses these challenges through flexible dataset uploads, interactive dashboards, hybrid anomaly detection, Gemini-powered conversational analysis and baseline forecasting.

## Key Features

- **Flexible Dataset Upload:** Upload CSV and Excel datasets with reusable dataset types, descriptions and column mappings.
- **Business Intelligence Dashboard:** Generate dataset-specific summaries, key metrics and interactive visualizations.
- **Hybrid Anomaly Detection:** Identify potentially unusual records using business rules, statistical techniques and machine learning.
- **Gemini AI Assistant:** Ask natural-language questions and receive explanations based on Python-generated analytical results.
- **Baseline Forecasting:** Estimate future monthly values using Linear Regression when sufficient historical data is available.
- **Document Intelligence:** Extract text from supported PDF and image documents through OCR when Tesseract is installed.
- **Local Data Persistence:** Store workspace and dataset information using browser-based IndexedDB.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, TypeScript |
| Application Framework | TanStack Start |
| Build Tool | Vite |
| Styling | Tailwind CSS, Radix UI |
| Charts | Recharts |
| Spreadsheet Processing | SheetJS (xlsx) |
| Backend | Python, FastAPI, Uvicorn |
| Data Processing | Pandas, NumPy |
| Machine Learning | Scikit-learn |
| Generative AI | Google Gemini Developer API |
| Anomaly Detection | Isolation Forest, IQR, MAD, Rule-Based Detection |
| Forecasting | Linear Regression |
| OCR | Tesseract OCR, pytesseract |
| PDF Processing | PyMuPDF |
| Image Processing | Pillow |
| Storage | IndexedDB |
| Deployment | Vercel |
| Version Control | Git, GitHub |

## Anomaly Detection Techniques

BizMind AI combines multiple techniques rather than relying on a single algorithm.

| Technique | Purpose |
|---|---|
| Rule-Based Detection | Identifies duplicate invoices, inventory inconsistencies, vendor billing deviations, self-approval patterns and configured split-payment conditions. |
| Interquartile Range (IQR) | Identifies extreme numerical values. |
| Median Absolute Deviation (MAD) | Identifies unusual values using a robust statistical measure. |
| Isolation Forest | Detects unusual patterns across numerical features using unsupervised machine learning. |

An anomaly indicates a potentially unusual pattern that may require investigation; it is not automatic proof of fraud.

## System Architecture

```text
             User
              |
              v
     React + TypeScript
          Frontend
              |
              v
      TanStack API Routes
              |
              v
        Python FastAPI
              |
       ----------------
       |       |      |
       v       v      v
     Pandas  ML    Gemini API
     NumPy   Models
       |       |      |
       ----------------
              |
              v
       Analytical Results
              |
              v
     Dashboard and AI Assistant

        IndexedDB
   Browser-side persistence
```

## How It Works

1. Users upload business datasets through the application.
2. They select or create a dataset type and provide its description.
3. Relevant columns are mapped according to the dataset structure.
4. Dataset information is persisted locally using IndexedDB.
5. Python performs calculations, statistical analysis and anomaly detection.
6. Gemini helps interpret natural-language questions and explain analytical results.
7. The dashboard presents relevant metrics, visualizations and insights.

## Supported Use Cases

- **Retail:** Product-wise sales, inventory analysis and remaining stock.
- **Education:** Student performance and subject-wise percentage analysis.
- **Healthcare:** Disease and case distribution analysis.
- **Banking:** Transaction analysis and unusual-value detection.
- **Weather:** Weather-condition and location-based comparisons.

The available analysis depends on the columns and records provided in each dataset.

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- Python 3.11+
- npm
- Google Gemini Developer API key for generative AI features

### 1. Clone the repository

```bash
git clone https://github.com/nayanagc/BizmindAI.git
cd BizmindAI
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Set up the Python backend

```bash
cd backend
py -m venv .venv
```

For Windows PowerShell:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Create the environment file:

```powershell
Copy-Item .env.example .env
```

Configure the following variables in `backend/.env`:

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
BIZMIND_GEMINI_MODEL=gemini-4-hydrogen
BIZMIND_GEMINI_DATA_CONSENT=true
```

Never commit your actual API key to GitHub.

### 4. Start the backend

From the backend directory:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 5. Start the frontend

Open another terminal in the project root:

```bash
npm run dev
```

Open the application at:

`http://localhost:5173`

## Project Links

- **Live Application:** https://bizmindai-seven.vercel.app/
- **GitHub Repository:** https://github.com/nayanagc/BizmindAI

## Current Implementation and Limitations

BizMind AI is an evolving working prototype.

- Business data is persisted in browser-side IndexedDB rather than a shared cloud database.
- The conversational assistant combines Python-based calculations with Gemini-generated explanations.
- Forecasting currently uses baseline Linear Regression.
- OCR requires the Tesseract executable to be installed and configured.
- Production-grade server-side authentication, RAG, vector database retrieval, LangGraph agents, automated bank reconciliation and advanced forecasting are future enhancements.

## Future Enhancements

- Retrieval-Augmented Generation (RAG) for document-based question answering.
- LangGraph-based intelligent workflows.
- Advanced forecasting and predictive analytics.
- Automated invoice and bank statement reconciliation.
- Expanded document intelligence and validation.
- Production-grade authentication and secure multi-user deployment.

## Project Status

**Working prototype with a live Vercel deployment.**

Developed as a final-year engineering project to explore practical applications of business intelligence, machine learning and generative AI.

             GitHub
               |
               v
             Vercel
               |
       TanStack Start
        React + TS
               |
       ----------------
       |              |
       v              v
    IndexedDB     API Routes
                      |
                      v
                  FastAPI
                      |
          -----------------------
          |          |          |
          v          v          v
        Pandas    Scikit-learn Gemini API
          |
          v
     Data Analysis

     
---

**BizMind AI — Understand your data. Detect irregularities. Make informed decisions.**
