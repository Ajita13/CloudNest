import { describe, expect, it } from 'vitest';
import { escapeCsvCell, serializeCsv } from './csv';

describe('CSV exporter & formula-injection safety', () => {
  it('escapes quotes, commas, newlines, and nullish values cleanly', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell('Hello, "CloudNest"\nNext line')).toBe(
      '"Hello, ""CloudNest""\nNext line"',
    );
  });

  it('neutralizes spreadsheet formula prefixes (=, +, -, @, tab)', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(escapeCsvCell('+1-555-0100')).toBe("'+1-555-0100");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
  });

  it('serializes CRLF tables accurately', () => {
    const csv = serializeCsv(
      ['Name', 'Email', 'Guests'],
      [
        ['Rohan Mehta', 'rohan@example.com', 4],
        ['Asha, VIP', 'asha@example.com', 2],
      ],
    );
    expect(csv).toBe(
      'Name,Email,Guests\r\nRohan Mehta,rohan@example.com,4\r\n"Asha, VIP",asha@example.com,2',
    );
  });
});
