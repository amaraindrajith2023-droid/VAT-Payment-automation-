export type TransactionType = 'Debit' | 'Credit';
export type VatApplicableFlag = 'Yes' | 'No';
export type VatDecision = 'Yes' | 'No' | 'Review Required';

export interface VatRule {
  id: number;
  keyword: string;
  transaction_type: TransactionType;
  vat_applicable: VatApplicableFlag;
  vat_rate: number;
}

export interface TransactionRecord {
  id: number;
  booking_date: string;
  details: string;
  transaction_type: TransactionType;
  amount: number;
  vat_rate: number;
  system_suggestion: VatDecision;
  user_decision: VatDecision;
}

export interface VatReturnRecord {
  id: number;
  vat_period: string;
  vat_rate: number;
  input_vat: number;
  output_vat: number;
  vat_payable: number;
  confirmed_at: string;
}

export interface HistoricalTransactionRecord {
  id: number;
  booking_date: string;
  details: string;
  transaction_type: TransactionType;
  amount: number;
  vat_rate: number;
  user_decision: VatDecision;
  vat_period: string;
  archived_at: string;
}

export interface CompanySettings {
  id?: number;
  company_name: string;
  business_id: string;
  vat_number: string;
  address: string;
  email: string;
  phone: string;
  vat_rate: number;
}

export interface VatSummaryMetrics {
  total: number;
  autoClassifiedCount: number;
  pendingReviewCount: number;
  eligibleCount: number;
  nonVatCount: number;
  totalDebit: number;
  totalCredit: number;
  inputVat: number;
  outputVat: number;
  vatPayable: number;
  autoMatchRate: number;
  vatRecoveryRatio: number;
}

export type PageId =
  | 'dashboard'
  | 'processing'
  | 'history'
  | 'bi'
  | 'assistant'
  | 'settings';
