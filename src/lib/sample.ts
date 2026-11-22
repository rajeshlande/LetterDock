import * as XLSX from 'xlsx'
import { uint8ToBase64 } from './format'

export const SAMPLE_COLUMNS = ['Name', 'Employee ID', 'Department', 'Designation', 'Joining Date', 'Salary', 'City']

export const SAMPLE_ROWS: Record<string, string>[] = [
  { Name: 'Aarav Deshmukh', 'Employee ID': 'MH-2026-0001', Department: 'Engineering', Designation: 'Senior Software Engineer', 'Joining Date': '01 December 2026', Salary: '18,50,000', City: 'Pune' },
  { Name: 'Meera Iyer', 'Employee ID': 'MH-2026-0002', Department: 'People & Culture', Designation: 'HR Manager', 'Joining Date': '08 December 2026', Salary: '15,20,000', City: 'Mumbai' },
  { Name: 'आरव कुलकर्णी', 'Employee ID': 'MH-2026-0003', Department: 'Finance', Designation: 'Senior Accountant', 'Joining Date': '15 December 2026', Salary: '12,75,000', City: 'Nagpur' },
  { Name: 'Rohan Malhotra', 'Employee ID': 'MH-2026-0004', Department: 'Sales', Designation: 'Account Executive', 'Joining Date': '21 December 2026', Salary: '11,30,000', City: 'Delhi' },
  { Name: 'Sneha Patil', 'Employee ID': 'MH-2026-0005', Department: 'Design', Designation: 'Product Designer', 'Joining Date': '29 December 2026', Salary: '14,60,000', City: 'Thane' },
  { Name: 'Karthik Nair', 'Employee ID': 'MH-2026-0006', Department: 'Engineering', Designation: 'DevOps Engineer', 'Joining Date': '05 January 2027', Salary: '16,90,000', City: 'Bengaluru' },
]

export function downloadSampleExcel() {
  const ws = XLSX.utils.json_to_sheet(SAMPLE_ROWS, { header: SAMPLE_COLUMNS })
  ws['!cols'] = SAMPLE_COLUMNS.map(c => ({ wch: Math.max(14, c.length + 4) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Employees')
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'sample_employees.xlsx'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export { uint8ToBase64 }
