import { getAccessToken } from './googleAuth';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  properties: {
    title: string;
  };
  sheets: Array<{
    properties: {
      title: string;
      sheetId: number;
    };
  }>;
}

export interface SheetValuesResponse {
  range: string;
  majorDimension: string;
  values?: string[][]; // Rows and cells
}

/**
 * Extracts spreadsheet ID from standard Google Sheets URL format
 */
export function extractSpreadsheetId(urlOrId: string): string {
  if (!urlOrId) return '';
  const cleaned = urlOrId.trim();
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    const match = cleaned.match(/\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : '';
  }
  return cleaned;
}

/**
 * Fetch general properties and sheet list from Google Sheets API
 */
export async function fetchSpreadsheetMetadata(spreadsheetId: string): Promise<SpreadsheetMetadata> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('No Google OAuth access token available. Please sign in again.');
  }

  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    }
  );

  if (!response.ok) {
    const errorDetails = await response.json().catch(() => ({}));
    const message = errorDetails?.error?.message || response.statusText;
    throw new Error(`Google Sheets API Error: ${message}`);
  }

  return response.json();
}

/**
 * Fetch rows values of a specific range / tab from Google Sheets API
 */
export async function fetchSheetValues(
  spreadsheetId: string,
  range: string
): Promise<SheetValuesResponse> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('No Google OAuth access token available. Please sign in again.');
  }

  // URL encode the range
  const encodedRange = encodeURIComponent(range);
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    }
  );

  if (!response.ok) {
    const errorDetails = await response.json().catch(() => ({}));
    const message = errorDetails?.error?.message || response.statusText;
    throw new Error(`Failed to load sheet values: ${message}`);
  }

  return response.json();
}
