# Project Mind Map — VATFlow AI v1.0

See also the visual image in [`mindmap.png`](./mindmap.png).

```mermaid
mindmap
  root((VATFlow AI v1.0))
    Frontend Workspace
      Executive Dashboard
        Operational KPIs
        VAT KPIs
        Business KPIs
        System KPIs
      VAT Processing Centre
        Excel Import .XLS / .XLSX
        Review & Overrides
        Create Rule From Row
        Validate & Submit Return
      VAT Return History
        Filed Returns Table
        CSV Export
        Archived Ledger Filters
      Business Intelligence
        Monthly VAT Trend Line
        Debit vs Credit Bar
        Supplier Distribution Pie
      VAT Intelligence Assistant
        Quick Prompt Library
        Live DB Grounded Q&A
      Settings & Maintenance
        Finnish Company Profile
        VAT Rate Presets 25.5%
        Rules Master Table
        Database Reset Tools
    VAT Processing Workflow
      1. Transaction Import
        SheetJS Parser
        Sample Template & Demo Batch
        Manual Entry Modal
      2. Review & Classify
        Keyword + Debit/Credit Match
        Approve or Override
      3. Validate & Calculate
        Zero Review Required Check
        Input VAT vs Output VAT
      4. Submit & Archive
        Save to VATRETURNS
        Archive to HISTORICAL_TRANSACTIONS
        Open Vero MyTax
    Intelligent VAT Engine & AI
      Classification Rules
        Yes / No / Review Required
        Auto-Reclassify Pending Rows
      Calculation Formula
        VAT = amount * rate / 100 + rate
        Payable = Output VAT - Input VAT
      Gemini AI Copilot
        POST /api/assistant
        Model gemini-4-hydrogen
        Server-side GEMINI_API_KEY
    Backend & SQLite Database
      Express Server server.ts
        Port 3000 + Vite Middleware
        REST API /api/*
      SQLite Tables vatflow.db
        RULES
        TRANSACTIONS
        VATRETURNS
        HISTORICAL_TRANSACTIONS
        COMPANY_SETTINGS
    Deliverables & Documentation
      PRD.md
      diagram.png
      mindmap.png
      MINDMAP.md
      TASKS.md
      README.md
      AGENTS.md
```
