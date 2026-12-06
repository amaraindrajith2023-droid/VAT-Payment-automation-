# VATFlow AI — Activity Workflow & Decision Tree

See also the visual diagram in [`workflow-decision-tree.png`](./workflow-decision-tree.png).

## Complete Activity & Decision Flow

```mermaid
flowchart TD
    A1["1. Import Transaction\n(.XLS / .XLSX, Demo Batch, or Manual Entry)"] --> D1{"Valid Row?\nDetails != empty AND Amount > 0"}
    D1 -- No --> R1["Skip / Reject Invalid Row"]
    D1 -- Yes --> A2["2. Intelligent VAT Classification Engine\nScan RULES table (keyword + Debit/Credit)"]

    A2 --> D2{"Rule Match Found?\ndetails includes keyword AND type == rule.type"}
    D2 -- No Match --> S3["Assign: Review Required"]
    D2 -- Match Found --> D2b{"rule.vat_applicable?"}
    D2b -- Yes --> S1["Assign: Yes (VAT Eligible)"]
    D2b -- No --> S2["Assign: No (Non-VAT / Exempt)"]

    S1 --> A3["3. Review & Override\n(VAT Processing Centre)"]
    S2 --> A3
    S3 --> A3

    A3 --> D3{"User Action?"}
    D3 -- "Approve / Override" --> U1["Update user_decision (Yes / No)\nPATCH /api/transactions"]
    D3 -- "+ Rule from Transaction" --> U2["Save rule to RULES (POST /api/rules)\n& auto-reclassify pending items"]
    U2 --> A3
    U1 --> A4["4. Click Validate Transactions"]

    A4 --> D4{"Pending Review = 0\nand Queue Not Empty?"}
    D4 -- No --> B1["Block Submission:\nHighlight remaining Review Required rows"]
    B1 --> A3
    D4 -- Yes --> A5["5. Calculate VAT Totals (e.g. 25.5%)"]

    A5 --> D5{"For each row:\nuser_decision == 'Yes'?"}
    D5 -- No --> V0["Excluded from VAT (€0.00)"]
    D5 -- Yes --> D5b{"Transaction Type?"}
    D5b -- Debit --> V1["Add to Recoverable Input VAT\n(amount * rate) / (100 + rate)"]
    D5b -- Credit --> V2["Add to Collected Output VAT\n(amount * rate) / (100 + rate)"]

    V0 --> N1["Compute Net VAT Liability\n= Output VAT - Input VAT"]
    V1 --> N1
    V2 --> N1

    N1 --> D6{"Net VAT Liability >= 0?"}
    D6 -- Yes --> L1["Payable to Vero"]
    D6 -- No --> L2["Refundable from Vero"]

    L1 --> A6["6. Submit VAT Return\n1) POST /api/vatreturns\n2) POST /api/archive-transactions\n3) Refresh Dashboard & History"]
    L2 --> A6

    A6 --> O1["7A. Open Vero MyTax\nhttps://www.vero.fi/en/e-file/mytax/"]
    A6 --> O2["7B. Update KPIs, BI Charts,\nArchive Ledger & Gemini Copilot"]
```

## Decision Rules Summary

| Decision Point | Condition | Branch A | Branch B |
|---|---|---|---|
| **Import Validation** | `details` present & `amount > 0` | Classify via `RULES` | Skip invalid row |
| **Rule Engine Match** | `details` includes `keyword` AND `transaction_type` matches | Apply `rule.vat_applicable` (`Yes`/`No`) | Flag as `Review Required` |
| **User Review** | User approves, overrides, or creates rule | Update `user_decision` | Add to `RULES` & reclassify queue |
| **Pre-Filing Gate** | `pendingReviewCount === 0` & `total > 0` | Enable VAT calculation & submission | Block & prompt review resolution |
| **VAT Calculation** | `user_decision === 'Yes'` | `Debit` → Input VAT · `Credit` → Output VAT | `No` → `€0.00` VAT |
| **Vero Settlement** | `Output VAT - Input VAT >= 0` | Net VAT Payable to Vero | Net VAT Refundable |
