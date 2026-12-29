export type AngleUnit = 'DEG' | 'RAD';

export type CalcMode =
  | 'CALCULATE'
  | 'COMPLEX'
  | 'BASE_N'
  | 'MATRIX'
  | 'COMPLEX_MATRIX'
  | 'VECTOR'
  | 'EQUATION'
  | 'FORMULAS'
  | 'STATISTICS'
  | 'DISTRIBUTION'
  | 'SPREADSHEET'
  | 'TABLE'
  | 'INEQUALITY'
  | 'RATIO'
  | 'GRAPH'
  | 'MATH_BOX';

export interface CustomFormula {
  id: string;
  name: string;
  params: string[];
  body: string;
  description?: string;
}

export type BaseType = 'DEC' | 'HEX' | 'BIN' | 'OCT';

export interface ResultDisplay {
  rawValue: unknown;
  coordinates?: { x: number; y: number };
  isComplex: boolean;
  isUnit: boolean;
  isError: boolean;
  errorMessage?: string;
  primaryText: string;
  primaryLatex: string;
  exactText?: string;
  exactLatex?: string;
  mixedText?: string;
  mixedLatex?: string;
  engText?: string;
  engLatex?: string;
  rectText?: string;
  rectLatex?: string;
  polarText?: string;
  polarLatex?: string;
  forcedComplexFormat?: 'rect' | 'polar';
  unitText?: string;
}

export interface HistoryEntry {
  editor?: string;
  id: string;
  expression: string;
  resultSummary: string;
  rectSummary?: string;
  polarSummary?: string;
  mode: CalcMode;
  angleUnit: AngleUnit;
  label?: string;
  timestamp: number;
}

export type VariableScope = Record<string, unknown>;
