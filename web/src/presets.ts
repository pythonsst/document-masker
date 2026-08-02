/** Reusable label sets, mirrored from document_masker/presets.py. */

export const DEFAULT_LABELS: string[] = [
  'Customer Name', 'Customer ID', 'Business Partner', 'BP',
  'Contract Account', 'CA', 'Contract Number', 'Service Agreement',
  'Date of Birth', 'DOB', "Driver's License", 'Drivers License',
  'Address', 'Bank Account', 'Routing Number', 'Invoice Number',
  'Payment Reference', 'Service Point ID', 'Premise Number',
  'Meter Number', 'Installation Number', 'Employee ID', 'Employee Name',
  'Assigned Employee', 'Support Engineer', 'Manager', 'Ticket Number',
  'Change Request', 'Passport Number', 'Passport', 'TIN', 'Hostname',
  'Account Number', 'Name',
]

export const PRESETS: Record<string, string[]> = {
  dte: [...DEFAULT_LABELS],
  utility: [...DEFAULT_LABELS],
  generic: [
    'Name', 'Customer Name', 'Full Name', 'Address', 'Date of Birth', 'DOB',
    'Account Number', 'Bank Account', 'Routing Number', 'Employee ID',
    'Passport Number', 'Passport', 'TIN', 'Invoice Number',
  ],
}
