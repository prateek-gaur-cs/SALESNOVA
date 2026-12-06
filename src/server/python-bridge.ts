import { spawn } from 'child_process';
import path from 'path';
import type { CleaningAction, DataQualityReport } from '../types/salesnova.ts';

const PYTHON_SCRIPT = path.resolve(process.cwd(), 'python', 'analytics_engine.py');

function runWithExecutable<T>(
  executable: string,
  payload: Record<string, unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const proc = spawn(executable, [PYTHON_SCRIPT], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('Python analytics engine timed out.'));
    }, 25000);

    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Python engine exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch (parseErr) {
        reject(new Error(`Failed to parse Python engine response: ${(parseErr as Error).message}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

async function runPythonEngine<T>(payload: Record<string, unknown>): Promise<T> {
  const candidates =
    process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
  let lastError: unknown;
  for (const bin of candidates) {
    try {
      return await runWithExecutable<T>(bin, payload);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      const msg = err instanceof Error ? err.message : '';
      lastError = err;
      if (
        code === 'ENOENT' ||
        msg.includes('exited with code 9009') ||
        msg.includes('Microsoft Store')
      ) {
        continue;
      }
      throw err;
    }
  }
  throw new Error(
    `Failed to invoke Python engine: ${lastError instanceof Error ? lastError.message : 'Python not found in PATH'}`
  );
}

export async function profileDatasetPython(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>
): Promise<DataQualityReport> {
  return runPythonEngine<DataQualityReport>({
    command: 'profile',
    rows,
    mapping,
  });
}

export interface CleanedRowStandard {
  order_id: string;
  order_date: string;
  ship_date: string;
  ship_mode: string;
  product_name: string;
  sku: string;
  category: string;
  sub_category: string;
  quantity: number;
  unit_price: number;
  sales: number;
  discount: number;
  profit: number;
  cost: number;
  customer_id: string;
  customer_name: string;
  segment: string;
  region: string;
  country: string;
  state: string;
  city: string;
  payment_method: string;
  status: string;
}

export async function cleanDatasetPython(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  enabledActions: string[]
): Promise<{
  cleanedRows: CleanedRowStandard[];
  qualityReport: DataQualityReport;
  cleaningLog: CleaningAction[];
  engine: string;
}> {
  return runPythonEngine({
    command: 'clean',
    rows,
    mapping,
    enabledActions,
  });
}

export interface PythonStatsResult {
  engine: string;
  revenueStdDev: number;
  profitStdDev: number;
  discountProfitCorrelation: number | null;
  medianOrderValue: number;
  p90OrderValue: number;
  lossMakingProductCount: number;
}

export async function analyzeMetricsPython(
  items: Array<{
    orderId: number;
    orderCode?: string;
    productName: string;
    sales: number;
    profit: number;
    discount: number;
  }>
): Promise<PythonStatsResult> {
  return runPythonEngine<PythonStatsResult>({
    command: 'analyze',
    items,
  });
}
