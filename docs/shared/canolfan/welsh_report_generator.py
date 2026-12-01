import pandas as pd  # type: ignore
import os
import re
import argparse
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, Tuple, Dict, Any
from openpyxl import load_workbook

# Global flags for non-interactive mode (set by argparse)
AUTO_YES = False
AUTO_TEMPLATE = None


def _update_globals(yes, template):
    """Update global flags from argparse (avoids 'global before declaration' issues)."""
    global AUTO_YES, AUTO_TEMPLATE
    AUTO_YES = yes
    AUTO_TEMPLATE = template


def confirm(prompt, default='y'):
    """Ask for confirmation, or auto-accept if --yes flag is set."""
    if AUTO_YES:
        print(f"{prompt} [auto: {default}]")
        return default
    return input(prompt).strip().lower()


# Excel export configuration
EXCEL_CONFIG = {
    'sheet_name': 'Templed Adrodd',
    # Folder structure
    'folders': {
        'reports_raw': 'reports_raw',          # Source CSVs from SSiW
        'combined_data': 'combined_data',      # For merged CSV comparison files
        'taenlen_monitro': 'taenlen_monitro',  # For Excel spreadsheets
    },
    # Month name to column mapping (1-indexed for openpyxl)
    'month_columns': {
        'Ebrill': 3,      # C
        'Mai': 4,         # D
        'Mehefin': 5,     # E
        'Gorffennaf': 6,  # F
        'Awst': 7,        # G
        'Medi': 8,        # H
        'Hydref': 9,      # I
        'Tachwedd': 10,   # J
        'Rhagfyr': 11,    # K
        'Ionawr': 12,     # L
        'Chwefror': 13,   # M
        'Mawrth': 14,     # N
    },
    # Row mapping (1-indexed for openpyxl)
    'rows': {
        'pawb': {
            'registered': 2,
            'monthly_5min': 8,
            'monthly_60min': 9,
            'monthly_100min': 10,
            'monthly_avg': 11,
            'cumulative_5min': 12,
            'cumulative_60min': 13,
            'cumulative_100min': 14,
            'cumulative_avg': 15,
        },
        'iau': {
            'registered': 3,
            'monthly_5min': 16,
            'monthly_60min': 17,
            'monthly_100min': 18,
            'monthly_avg': 19,
        }
    }
}


def ensure_folders_exist():
    """Create the folder structure if it doesn't exist"""
    for folder_name in EXCEL_CONFIG['folders'].values():
        Path(folder_name).mkdir(exist_ok=True)


def find_latest_template() -> Optional[str]:
    """
    Find the latest taenlen monitro Excel file based on date in filename.
    Searches in taenlen_monitro folder first, then current directory.
    
    Returns:
        Path to the latest template, or None if not found
    """
    
    # Date pattern in filenames: DD_MM_YYYY or DD.MM.YYYY or similar
    date_pattern = r'(\d{1,2})[_.](\d{1,2})[_.](\d{2,4})'
    
    def extract_date_from_filename(filepath: Path) -> Optional[datetime]:
        """Extract date from filename"""
        match = re.search(date_pattern, filepath.name)
        if match:
            day = int(match.group(1))
            month = int(match.group(2))
            year = int(match.group(3))
            if year < 100:
                year += 2000
            try:
                return datetime(year, month, day)
            except ValueError:
                return None
        return None
    
    # Search locations in order of preference
    search_locations = [
        Path(EXCEL_CONFIG['folders']['taenlen_monitro']),
        Path('.')
    ]
    
    all_templates = []
    
    for location in search_locations:
        if location.exists():
            # Look for Excel files with Taenlen or Monitro in the name
            for pattern in ['*Taenlen*.xlsx', '*Monitro*.xlsx', '*taenlen*.xlsx', '*monitro*.xlsx']:
                for filepath in location.glob(pattern):
                    file_date = extract_date_from_filename(filepath)
                    if file_date:
                        all_templates.append((filepath, file_date))
    
    if not all_templates:
        return None
    
    # Sort by date, newest first
    all_templates.sort(key=lambda x: x[1], reverse=True)
    
    return str(all_templates[0][0])


def get_output_path(filename: str, folder_type: str) -> Path:
    """
    Get the full output path for a file, ensuring the folder exists.
    
    Args:
        filename: The filename to save
        folder_type: 'combined_data' or 'taenlen_monitro'
    
    Returns:
        Full path including folder
    """
    folder = Path(EXCEL_CONFIG['folders'].get(folder_type, '.'))
    folder.mkdir(exist_ok=True)
    return folder / filename

def extract_date_and_age_group(file_path) -> Tuple[Optional[datetime], str]:
    """Extract date and age group from CSV file"""
    
    # Read first few lines to get header info for age group detection
    with open(file_path, 'r', encoding='utf-8') as f:
        first_line = f.readline().strip()
    
    # Extract date from FILENAME (not header, as header is group creation date)
    filename = Path(file_path).name
    report_date: Optional[datetime] = None
    
    # Flexible date extraction - handles:
    # - DD.MM.YYYY or DD.MM.YY
    # - D.M.YY (without leading zeros)
    # - Separators: - _ or none before the date portion
    # Examples: report-pawb-12.01.2025.csv, report_iau_1.5.25.csv
    
    # Pattern: 1-2 digit day, dot, 1-2 digit month, dot, 2 or 4 digit year
    date_pattern = r'(\d{1,2})\.(\d{1,2})\.(\d{2,4})'
    match = re.search(date_pattern, filename)
    
    if match:
        day = int(match.group(1))
        month = int(match.group(2))
        year = int(match.group(3))
        
        # Handle 2-digit years (assume 2000s)
        if year < 100:
            year += 2000
        
        try:
            report_date = datetime(year, month, day)
        except ValueError:
            # Invalid date (e.g., 31.02.2025)
            report_date = None
    
    # Detect age group: check header for 16-24/16-25, then fall back to filename
    is_young_people = '16-24' in first_line or '16-25' in first_line
    if not is_young_people:
        # Check filename (e.g. report-iau-13.03.2026.csv)
        is_young_people = '-iau-' in filename.lower() or '_iau_' in filename.lower() or filename.lower().startswith('iau')
    age_group = 'Iau' if is_young_people else 'Pawb'
    
    return report_date, age_group

def clean_csv_data(file_path):
    """Clean the CSV data by removing extra columns and average rows"""
    
    # Read the raw CSV
    df = pd.read_csv(file_path, encoding='utf-8')
    
    # Get the email and app mins columns (should be 3rd and 4th columns)
    email_col = df.columns[2] if len(df.columns) > 2 else 'Email'
    mins_col = df.columns[3] if len(df.columns) > 3 else 'App Mins'
    
    # Create cleaned dataframe with just email and minutes
    cleaned_df = df[[email_col, mins_col]].copy()
    cleaned_df.columns = ['email', 'minutes']
    
    # Remove rows that are clearly not learner data:
    # - Rows with missing/empty emails
    # - Rows where email contains 'Average' (summary rows)
    # - Rows where email is just whitespace
    cleaned_df = cleaned_df.dropna(subset=['email'])
    cleaned_df = cleaned_df[~cleaned_df['email'].astype(str).str.contains('Average', na=False, case=False)]
    cleaned_df = cleaned_df[cleaned_df['email'].astype(str).str.strip() != '']
    
    # Keep all valid learners INCLUDING those with 0 minutes
    # (these could be existing users with no recent activity or new users)
    
    # Ensure minutes column is numeric, convert any non-numeric to 0
    cleaned_df['minutes'] = pd.to_numeric(cleaned_df['minutes'], errors='coerce').fillna(0)
    
    # Normalize email case and clean whitespace
    cleaned_df['email'] = cleaned_df['email'].astype(str).str.lower().str.strip()
    
    print(f"  📊 Cleaned data: {len(cleaned_df)} learners found")
    
    return cleaned_df

def find_matching_files(folder_path=None):
    """
    Find all CSV files and group them by age group and date.
    
    Scans reports_raw/ folder first. If not found or empty, falls back to 
    the provided folder_path (or current directory if not specified).
    """
    
    csv_files = []
    
    # Determine which folder to scan
    reports_raw_folder = Path(EXCEL_CONFIG['folders']['reports_raw'])
    
    if folder_path is None:
        # Auto-detect: try reports_raw first, then current directory
        if reports_raw_folder.exists() and any(reports_raw_folder.glob('*.csv')):
            folder = reports_raw_folder
            print(f"📂 Scanning {folder}/")
        else:
            folder = Path('.')
            if reports_raw_folder.exists():
                print(f"📂 No CSVs in {reports_raw_folder}/, scanning current directory")
            else:
                print(f"📂 Scanning current directory")
    else:
        folder = Path(folder_path)
    
    for file_path in folder.glob('*.csv'):
        try:
            date, age_group = extract_date_and_age_group(file_path)
            if date:
                csv_files.append({
                    'path': file_path,
                    'date': date,
                    'age_group': age_group,
                    'filename': file_path.name
                })
        except Exception as e:
            print(f"Warning: Could not process {file_path.name}: {e}")
    
    return csv_files

def find_best_file_pairs(csv_files):
    """Find the best pairs of files (most recent two that are roughly 1 month apart) for each age group"""
    
    # Group by age group
    groups = {}
    for file_info in csv_files:
        age_group = file_info['age_group']
        if age_group not in groups:
            groups[age_group] = []
        groups[age_group].append(file_info)
    
    pairs = {}
    for age_group, files in groups.items():
        if len(files) < 2:
            print(f"⚠️  Only {len(files)} file(s) found for {age_group} group - need at least 2 for comparison")
            continue
            
        # Sort by date (newest first)
        files.sort(key=lambda x: x['date'], reverse=True)
        
        # Start with the newest file and find the best older match
        newest_file = files[0]
        best_pair = None
        
        # Look for a file roughly 28-35 days before the newest
        for older_file in files[1:]:
            days_diff = (newest_file['date'] - older_file['date']).days
            
            # Prefer files that are roughly 1 month apart (28-35 days)
            if 25 <= days_diff <= 40:  # About a month
                best_pair = (older_file, newest_file, days_diff)
                break  # Take the first (most recent) good match
        
        # If no good monthly pair found, use the two most recent files
        if not best_pair and len(files) >= 2:
            older_file = files[1]  # Second newest
            newer_file = files[0]  # Newest
            days_diff = (newer_file['date'] - older_file['date']).days
            best_pair = (older_file, newer_file, days_diff)
        
        if best_pair:
            pairs[age_group] = best_pair
    
    return pairs

def find_three_month_files(csv_files):
    """Find the three most recent files for each age group for two-month comparison"""
    
    # Group by age group
    groups = {}
    for file_info in csv_files:
        age_group = file_info['age_group']
        if age_group not in groups:
            groups[age_group] = []
        groups[age_group].append(file_info)
    
    three_month_sets = {}
    for age_group, files in groups.items():
        if len(files) < 3:
            print(f"⚠️  Only {len(files)} file(s) found for {age_group} group - need at least 3 for two-month comparison")
            continue
            
        # Sort by date (newest first)
        files.sort(key=lambda x: x['date'], reverse=True)
        
        # Take the three most recent files
        newest = files[0]
        middle = files[1]
        oldest = files[2]
        
        days_diff_1 = (middle['date'] - oldest['date']).days
        days_diff_2 = (newest['date'] - middle['date']).days
        
        three_month_sets[age_group] = (oldest, middle, newest, days_diff_1, days_diff_2)
    
    return three_month_sets

def calculate_usage_stats(data, usage_column):
    """Calculate usage statistics for a given usage column"""
    # Count learners above thresholds
    above_5min = len(data[data[usage_column] > 5])
    above_60min = len(data[data[usage_column] > 60])
    above_100min = len(data[data[usage_column] > 100])
    
    # Calculate averages
    avg_all = data[usage_column].mean()
    above_3min_data = data[data[usage_column] > 3]
    avg_above_3min = above_3min_data[usage_column].mean() if len(above_3min_data) > 0 else 0
    
    return {
        'above_5min': above_5min,
        'above_60min': above_60min,
        'above_100min': above_100min,
        'avg_all': avg_all,
        'avg_above_3min': avg_above_3min
    }


def get_welsh_month_name(date: datetime) -> str:
    """Convert a datetime to Welsh month name"""
    welsh_months = {
        1: 'Ionawr', 2: 'Chwefror', 3: 'Mawrth', 4: 'Ebrill',
        5: 'Mai', 6: 'Mehefin', 7: 'Gorffennaf', 8: 'Awst',
        9: 'Medi', 10: 'Hydref', 11: 'Tachwedd', 12: 'Rhagfyr'
    }
    return welsh_months[date.month]


def get_financial_year(date: datetime) -> str:
    """
    Get the financial year string for a date.
    Financial year runs April to March.
    
    Examples:
        January 2026 → "2025-26"
        March 2026 → "2025-26"
        April 2026 → "2026-27"
        December 2025 → "2025-26"
    """
    if date.month >= 4:  # April onwards
        start_year = date.year
    else:  # January to March
        start_year = date.year - 1
    
    end_year_short = str(start_year + 1)[-2:]  # Last 2 digits
    return f"{start_year}-{end_year_short}"


def build_excel_data(
    pawb_results: Optional[Dict[str, Any]],
    iau_results: Optional[Dict[str, Any]]
) -> Dict[str, Dict[int, Any]]:
    """
    Build a dictionary of data to write to Excel.
    
    Returns:
        Dict mapping group name to {row: value} pairs
    """
    data = {'pawb': {}, 'iau': {}}
    
    if pawb_results:
        rows = EXCEL_CONFIG['rows']['pawb']
        data['pawb'] = {
            rows['registered']: pawb_results['total_learners'],
            rows['monthly_5min']: pawb_results['monthly_stats']['above_5min'],
            rows['monthly_60min']: pawb_results['monthly_stats']['above_60min'],
            rows['monthly_100min']: pawb_results['monthly_stats']['above_100min'],
            rows['monthly_avg']: f"{pawb_results['monthly_stats']['avg_all']:.1f} munud (pawb), {pawb_results['monthly_stats']['avg_above_3min']:.1f} munud (dros 3 munud)",
            rows['cumulative_5min']: pawb_results['cumulative_stats']['above_5min'],
            rows['cumulative_60min']: pawb_results['cumulative_stats']['above_60min'],
            rows['cumulative_100min']: pawb_results['cumulative_stats']['above_100min'],
            rows['cumulative_avg']: f"{pawb_results['cumulative_stats']['avg_all']:.1f} munud (pawb), {pawb_results['cumulative_stats']['avg_above_3min']:.1f} munud (dros 3 munud)",
        }
    
    if iau_results:
        rows = EXCEL_CONFIG['rows']['iau']
        data['iau'] = {
            rows['registered']: iau_results['total_learners'],
            rows['monthly_5min']: iau_results['monthly_stats']['above_5min'],
            rows['monthly_60min']: iau_results['monthly_stats']['above_60min'],
            rows['monthly_100min']: iau_results['monthly_stats']['above_100min'],
            rows['monthly_avg']: f"{iau_results['monthly_stats']['avg_all']:.1f} munud (pawb), {iau_results['monthly_stats']['avg_above_3min']:.1f} munud (dros 3 munud)",
        }
    
    return data


def get_row_label(row: int) -> str:
    """Get a human-readable label for a row number"""
    row_labels = {}
    for group in ['pawb', 'iau']:
        for label, r in EXCEL_CONFIG['rows'][group].items():
            row_labels[r] = f"{group.capitalize()} - {label.replace('_', ' ')}"
    return row_labels.get(row, f"Row {row}")


def read_existing_column_data(ws, col: int, data_to_write: Dict[str, Dict[int, Any]]) -> Dict[int, Any]:
    """
    Read existing values from a column for the rows we care about.
    
    Returns:
        Dict mapping row number to existing value
    """
    existing = {}
    for group_data in data_to_write.values():
        for row in group_data.keys():
            cell_value = ws.cell(row=row, column=col).value
            existing[row] = cell_value
    return existing


def compare_and_show_differences(
    existing: Dict[int, Any],
    new_data: Dict[str, Dict[int, Any]],
    month_name: str
) -> Tuple[bool, bool, list]:
    """
    Compare existing data with new data and show differences.
    
    Returns:
        Tuple of (has_existing_data, has_differences, list of difference descriptions)
    """
    has_existing_data = False
    differences = []
    
    for group, group_data in new_data.items():
        for row, new_value in group_data.items():
            old_value = existing.get(row)
            
            if old_value is not None and str(old_value).strip() != '':
                has_existing_data = True
                
                # Compare values (handle numeric vs string comparison)
                old_str = str(old_value).strip() if old_value is not None else ''
                new_str = str(new_value).strip() if new_value is not None else ''
                
                if old_str != new_str:
                    label = get_row_label(row)
                    differences.append({
                        'label': label,
                        'old': old_value,
                        'new': new_value
                    })
    
    return has_existing_data, len(differences) > 0, differences


def display_differences(differences: list, month_name: str) -> None:
    """Display the differences in a readable format"""
    print(f"\n⚠️  Changes detected for {month_name}:")
    print("-" * 50)
    for diff in differences:
        print(f"  {diff['label']}:")
        print(f"    Old: {diff['old']}")
        print(f"    New: {diff['new']}")
    print("-" * 50)


def export_to_excel(
    pawb_results: Optional[Dict[str, Any]],
    iau_results: Optional[Dict[str, Any]],
    report_date: datetime,
    template_path: str
) -> Optional[str]:
    """
    Export report results to Excel spreadsheet.
    
    Args:
        pawb_results: Dictionary with total_learners, monthly_stats, cumulative_stats for Pawb group
        iau_results: Dictionary with total_learners, monthly_stats, cumulative_stats for Iau group
        report_date: The date of the newer report file
        template_path: Path to the Excel template file
    
    Returns:
        Path to the saved Excel file, or None if export failed
    """
    
    if not os.path.exists(template_path):
        print(f"❌ Template file not found: {template_path}")
        return None
    
    # Get the Welsh month name
    month_name = get_welsh_month_name(report_date)
    
    if month_name not in EXCEL_CONFIG['month_columns']:
        print(f"❌ Month '{month_name}' not configured for Excel export")
        return None
    
    col = EXCEL_CONFIG['month_columns'][month_name]
    
    # Build the data we want to write
    new_data = build_excel_data(pawb_results, iau_results)
    
    try:
        # Load the workbook
        wb = load_workbook(template_path)
        ws = wb[EXCEL_CONFIG['sheet_name']]
        
        # Read existing data and compare
        existing = read_existing_column_data(ws, col, new_data)
        has_existing, has_diff, differences = compare_and_show_differences(existing, new_data, month_name)
        
        if has_existing:
            if has_diff:
                display_differences(differences, month_name)
                response = confirm(f"Overwrite {month_name} column with new data? (y/n): ")
                if response != 'y':
                    print("❌ Export cancelled")
                    return None
            else:
                print(f"ℹ️  {month_name} column already has identical data - no changes needed")
                response = confirm("Continue with export anyway? (y/n): ")
                if response != 'y':
                    print("❌ Export cancelled")
                    return None
        
        # Write the data
        for group, group_data in new_data.items():
            for row, value in group_data.items():
                ws.cell(row=row, column=col, value=value)
        
        # Generate output filename and path
        date_str = report_date.strftime("%d_%m_%Y")
        financial_year = get_financial_year(report_date)
        output_filename = f"{financial_year}_Taenlen_Fonitro_SSiW_{date_str}.xlsx"
        output_path = get_output_path(output_filename, 'taenlen_monitro')
        
        # Check if output file already exists and is different from template
        if output_path.exists() and str(output_path.resolve()) != str(Path(template_path).resolve()):
            print(f"\n⚠️  Output file already exists: {output_path}")
            response = confirm("Overwrite? (y/n): ")
            if response != 'y':
                print("❌ Export cancelled")
                return None
        
        # Save the file
        wb.save(output_path)
        
        print(f"📁 Saved to: {output_path}")
        return str(output_path)
        
    except Exception as e:
        print(f"❌ Error exporting to Excel: {e}")
        return None


def offer_excel_export(
    pawb_results: Optional[Dict[str, Any]],
    iau_results: Optional[Dict[str, Any]],
    report_date: datetime
) -> None:
    """Offer to export results to Excel after report generation"""
    
    if not pawb_results and not iau_results:
        return
    
    print("\n" + "-"*40)
    response = confirm("Export to Excel? (y/n): ")

    if response != 'y':
        return

    # Find the latest template automatically
    template_path = AUTO_TEMPLATE or find_latest_template()

    if template_path:
        print(f"📄 Using template: {template_path}")
        if not AUTO_YES:
            use_default = input("Use this template? (y/n, or enter path to different file): ").strip()
            if use_default.lower() == 'n':
                template_path = input("Template path: ").strip()
            elif use_default.lower() != 'y' and use_default:
                template_path = use_default
    else:
        print("❌ No template file found automatically.")
        if not AUTO_YES:
            template_path = input("Enter path to Excel template: ").strip()

    if template_path:
        export_to_excel(pawb_results, iau_results, report_date, template_path)


def export_multi_month_to_excel(
    periods_data: list,
    template_path: str
) -> Optional[str]:
    """
    Export multiple months of report results to Excel spreadsheet.
    
    Args:
        periods_data: List of dicts, each containing:
            - 'date': datetime for the report period
            - 'pawb_results': Dict with total_learners, monthly_stats, cumulative_stats (or None)
            - 'iau_results': Dict with total_learners, monthly_stats, cumulative_stats (or None)
        template_path: Path to the Excel template file
    
    Returns:
        Path to the saved Excel file, or None if export failed
    """
    
    if not os.path.exists(template_path):
        print(f"❌ Template file not found: {template_path}")
        return None
    
    if not periods_data:
        print("❌ No data to export")
        return None
    
    try:
        # Load the workbook
        wb = load_workbook(template_path)
        ws = wb[EXCEL_CONFIG['sheet_name']]
        
        # Track all changes across all months
        all_differences = []
        all_identical = []
        months_with_existing_data = []
        
        # Check each period for existing data and differences
        for period in periods_data:
            report_date = period['date']
            month_name = get_welsh_month_name(report_date)
            
            if month_name not in EXCEL_CONFIG['month_columns']:
                print(f"⚠️  Month '{month_name}' not configured - skipping")
                continue
            
            col = EXCEL_CONFIG['month_columns'][month_name]
            new_data = build_excel_data(period.get('pawb_results'), period.get('iau_results'))
            
            # Read existing and compare
            existing = read_existing_column_data(ws, col, new_data)
            has_existing, has_diff, differences = compare_and_show_differences(existing, new_data, month_name)
            
            if has_existing:
                months_with_existing_data.append(month_name)
                if has_diff:
                    all_differences.append({
                        'month': month_name,
                        'differences': differences
                    })
                else:
                    all_identical.append(month_name)
        
        # Report findings
        if all_differences:
            print(f"\n⚠️  Found differences in {len(all_differences)} month(s):")
            for month_diff in all_differences:
                display_differences(month_diff['differences'], month_diff['month'])
        
        if all_identical:
            print(f"\nℹ️  Identical data already exists for: {', '.join(all_identical)}")
        
        # Ask for confirmation if there's existing data
        if months_with_existing_data:
            if all_differences:
                response = confirm(f"\nOverwrite data for {', '.join(months_with_existing_data)}? (y/n): ")
            else:
                response = confirm(f"\nNo changes needed. Continue with export anyway? (y/n): ")
            
            if response != 'y':
                print("❌ Export cancelled")
                return None
        
        # Write all the data
        for period in periods_data:
            report_date = period['date']
            month_name = get_welsh_month_name(report_date)
            
            if month_name not in EXCEL_CONFIG['month_columns']:
                continue
            
            col = EXCEL_CONFIG['month_columns'][month_name]
            new_data = build_excel_data(period.get('pawb_results'), period.get('iau_results'))
            
            for group, group_data in new_data.items():
                for row, value in group_data.items():
                    ws.cell(row=row, column=col, value=value)
        
        # Generate output filename based on the newest date
        newest_date = max(p['date'] for p in periods_data)
        date_str = newest_date.strftime("%d_%m_%Y")
        financial_year = get_financial_year(newest_date)
        output_filename = f"{financial_year}_Taenlen_Fonitro_SSiW_{date_str}.xlsx"
        output_path = get_output_path(output_filename, 'taenlen_monitro')
        
        # Check if output file already exists
        if output_path.exists() and str(output_path.resolve()) != str(Path(template_path).resolve()):
            print(f"\n⚠️  Output file already exists: {output_path}")
            response = confirm("Overwrite? (y/n): ")
            if response != 'y':
                print("❌ Export cancelled")
                return None
        
        # Save the file
        wb.save(output_path)
        
        months_written = [get_welsh_month_name(p['date']) for p in periods_data]
        print(f"📁 Saved to: {output_path}")
        print(f"   Months updated: {', '.join(months_written)}")
        return str(output_path)
        
    except Exception as e:
        print(f"❌ Error exporting to Excel: {e}")
        return None


def offer_multi_month_excel_export(periods_data: list) -> None:
    """Offer to export multiple months of results to Excel"""
    
    if not periods_data:
        return
    
    months = [get_welsh_month_name(p['date']) for p in periods_data]
    
    print("\n" + "-"*40)
    response = confirm(f"Export to Excel ({', '.join(months)})? (y/n): ")

    if response != 'y':
        return

    # Find the latest template automatically
    template_path = AUTO_TEMPLATE or find_latest_template()

    if template_path:
        print(f"📄 Using template: {template_path}")
        if not AUTO_YES:
            use_default = input("Use this template? (y/n, or enter path to different file): ").strip()
            if use_default.lower() == 'n':
                template_path = input("Template path: ").strip()
            elif use_default.lower() != 'y' and use_default:
                template_path = use_default
    else:
        print("❌ No template file found automatically.")
        if not AUTO_YES:
            template_path = input("Enter path to Excel template: ").strip()

    if template_path:
        export_multi_month_to_excel(periods_data, template_path)

def merge_csv_files(file_paths: list, group_name: str, collection_date: str, output_dir: Optional[str] = None) -> str:
    """
    Merge multiple CSV files into one, removing duplicate headers and average rows.
    
    Args:
        file_paths: List of paths to CSV files to merge
        group_name: 'pawb' or 'iau'
        collection_date: Date string in format DD.MM.YY or DD.MM.YYYY
        output_dir: Directory for output file (defaults to script directory)
    
    Returns:
        Path to the merged file
    """
    
    if not file_paths:
        raise ValueError("No file paths provided")
    
    # Validate group name
    group_name = group_name.lower().strip()
    if group_name not in ('pawb', 'iau'):
        raise ValueError(f"Group name must be 'pawb' or 'iau', got: {group_name}")
    
    # Parse and validate date, normalize to DD.MM.YYYY format
    try:
        date_parts = collection_date.split('.')
        if len(date_parts) == 3:
            day, month, year = date_parts
            # Normalize year to 4 digits
            if len(year) == 2:
                year = '20' + year
            # Validate the date
            datetime(int(year), int(month), int(day))
            # Store normalized date string
            normalized_date = f"{day}.{month}.{year}"
        else:
            raise ValueError("Invalid date format")
    except Exception as e:
        raise ValueError(f"Date must be in DD.MM.YY or DD.MM.YYYY format (e.g., 25.11.2025), got: {collection_date}") from e
    
    print(f"\n🔄 Merging {len(file_paths)} files...")
    
    all_dataframes = []
    header_saved = None
    
    for i, file_path in enumerate(file_paths):
        path = Path(file_path.strip())
        if not path.exists():
            print(f"  ⚠️  File not found: {path}")
            continue
        
        print(f"  📄 Reading: {path.name}")
        
        try:
            # Read the raw CSV
            df = pd.read_csv(path, encoding='utf-8')
            
            # Save the header from the first file
            if header_saved is None:
                header_saved = df.columns.tolist()
            
            # Remove average/summary rows (typically at the bottom)
            # Look for rows where any cell contains 'Average'
            mask = df.apply(lambda row: row.astype(str).str.contains('Average', case=False, na=False).any(), axis=1)
            df = df[~mask]
            
            # Also remove any rows that look like headers (in case files weren't split cleanly)
            if i > 0 and len(df) > 0:
                # Check if first row matches header pattern
                first_row = df.iloc[0].astype(str).tolist()
                if header_saved and first_row == [str(h) for h in header_saved]:
                    df = df.iloc[1:]
            
            print(f"    → {len(df)} rows after cleaning")
            all_dataframes.append(df)
            
        except Exception as e:
            print(f"  ❌ Error reading {path.name}: {e}")
            continue
    
    if not all_dataframes:
        raise ValueError("No valid data could be read from the provided files")
    
    # Concatenate all dataframes
    merged_df = pd.concat(all_dataframes, ignore_index=True)
    
    # Remove any duplicate rows (same email, same data)
    initial_count = len(merged_df)
    merged_df = merged_df.drop_duplicates()
    if len(merged_df) < initial_count:
        print(f"  🔍 Removed {initial_count - len(merged_df)} duplicate rows")
    
    # Create output filename
    # Format: report-{group}-DD.MM.YYYY.csv -> report-pawb-12.05.2025.csv
    # Convert date to full year format if needed
    date_parts = collection_date.split('.')
    day, month, year = date_parts
    if len(year) == 2:
        year = '20' + year
    formatted_date = f"{day}.{month}.{year}"
    output_filename = f"report-{group_name}-{formatted_date}.csv"
    
    # Determine output directory
    if output_dir:
        output_path = Path(output_dir) / output_filename
    else:
        # Default to current working directory
        output_path = Path.cwd() / output_filename
    
    # Save merged file
    merged_df.to_csv(output_path, index=False, encoding='utf-8')
    
    print(f"\n✅ Merged file saved: {output_path}")
    print(f"   Total rows: {len(merged_df)}")
    
    return str(output_path)


def interactive_merge():
    """Interactive mode for merging files"""
    
    print("\n🔄 CSV File Merger")
    print("=" * 40)
    
    # Get group name
    while True:
        group_name = input("\nEnter group name (pawb/iau): ").strip().lower()
        if group_name in ('pawb', 'iau'):
            break
        print("❌ Please enter 'pawb' or 'iau'")
    
    # Get date
    while True:
        collection_date = input("Enter collection date (DD.MM.YY, e.g., 11.07.25): ").strip()
        try:
            date_parts = collection_date.split('.')
            if len(date_parts) == 3:
                day, month, year = date_parts
                datetime(int('20' + year) if len(year) == 2 else int(year), int(month), int(day))
                break
        except:
            pass
        print("❌ Please enter date in DD.MM.YY format")
    
    # Get file paths
    print("\nPaste the file paths (one per line, or space-separated).")
    print("Press Enter twice when done:\n")
    
    file_paths = []
    empty_count = 0
    
    while True:
        line = input()
        if not line.strip():
            empty_count += 1
            if empty_count >= 1 and file_paths:
                break
        else:
            empty_count = 0
            # Handle both newline-separated and space-separated paths
            # Also handle paths with spaces that might be quoted
            if '"' in line or "'" in line:
                # Handle quoted paths
                import shlex
                try:
                    paths = shlex.split(line)
                except:
                    paths = [line.strip()]
            else:
                # Check if it looks like multiple paths (has .csv in the middle)
                if '.csv ' in line.lower() or '.csv\t' in line.lower():
                    # Split on .csv and reconstruct
                    parts = re.split(r'(\.csv)', line, flags=re.IGNORECASE)
                    paths = []
                    i = 0
                    while i < len(parts) - 1:
                        if parts[i+1].lower() == '.csv':
                            paths.append((parts[i] + parts[i+1]).strip())
                            i += 2
                        else:
                            i += 1
                else:
                    paths = [line.strip()]
            
            file_paths.extend([p for p in paths if p.strip()])
    
    if not file_paths:
        print("❌ No file paths provided")
        return
    
    print(f"\n📋 Files to merge: {len(file_paths)}")
    for fp in file_paths:
        print(f"   - {fp}")
    
    try:
        output_path = merge_csv_files(file_paths, group_name, collection_date)
        print(f"\n🎉 Merge complete!")
    except Exception as e:
        print(f"\n❌ Error during merge: {e}")


def generate_automatic_welsh_report(folder_path=None):
    """Generate Welsh report automatically from files in folder"""
    
    print("🔍 Scanning for CSV files...")
    csv_files = find_matching_files(folder_path)
    
    if not csv_files:
        print("❌ No valid CSV files found.")
        return
    
    print(f"📁 Found {len(csv_files)} CSV files")
    
    # Find best file pairs
    file_pairs = find_best_file_pairs(csv_files)
    
    if not file_pairs:
        print("❌ No suitable file pairs found.")
        return
    
    print("\n📊 File pairs found:")
    for age_group, (older, newer, days_diff) in file_pairs.items():
        print(f"  {age_group}: {older['filename']} → {newer['filename']} ({days_diff} days apart)")
        
        if days_diff < 20 or days_diff > 45:
            response = confirm(f"⚠️  Warning: Files are {days_diff} days apart (not ideal for monthly comparison). Continue? (y/n): ")
            if response.lower() != 'y':
                print("❌ Cancelled by user")
                return
    
    print("\n=== ADRODDIAD CYMRAEG ===\n")
    
    # Process each age group and store results
    pawb_results = None
    iau_results = None
    
    for age_group, (older_file, newer_file, days_diff) in file_pairs.items():
        
        print(f"📈 Processing {age_group} group...")
        
        # Load and clean data
        older_data = clean_csv_data(older_file['path'])
        newer_data = clean_csv_data(newer_file['path'])
        
        # Merge the datasets
        combined_data = pd.merge(older_data, newer_data, on='email', how='outer', suffixes=('_old', '_new'))
        combined_data.fillna(0, inplace=True)
        
        # Calculate monthly usage (difference)
        combined_data['monthly_usage'] = combined_data['minutes_new'] - combined_data['minutes_old']
        
        # Calculate stats
        total_learners = len(combined_data)
        monthly_stats = calculate_usage_stats(combined_data, 'monthly_usage')
        cumulative_stats = calculate_usage_stats(combined_data, 'minutes_new')
        
        # Store results for later use
        if age_group == 'Pawb':
            pawb_results = {
                'total_learners': total_learners,
                'monthly_stats': monthly_stats,
                'cumulative_stats': cumulative_stats
            }
        elif age_group == 'Iau':
            iau_results = {
                'total_learners': total_learners,
                'monthly_stats': monthly_stats,
                'cumulative_stats': cumulative_stats
            }
        
        # Save combined data for reference
        output_filename = f'combined_{age_group}_{older_file["date"].strftime("%Y%m")}_to_{newer_file["date"].strftime("%Y%m")}.csv'
        output_path = get_output_path(output_filename, 'combined_data')
        combined_data.to_csv(output_path, index=False)
        print(f"💾 Data saved to: {output_path}")
    
    # Now display the Welsh report
    print("\n" + "="*50)
    print("📋 WELSH REPORT OUTPUT:")
    print("="*50)
    
    # Registration line
    if pawb_results and iau_results:
        print(f"Niferoedd wedi cofrestru wrth ddilyn y ddolen: {pawb_results['total_learners']}+{iau_results['total_learners']}")
    elif pawb_results:
        print(f"Niferoedd wedi cofrestru wrth ddilyn y ddolen: {pawb_results['total_learners']}")
    
    # Main stats (Pawb group)
    if pawb_results:
        print(f"\n5 munud: {pawb_results['monthly_stats']['above_5min']} o ddysgwyr, " +
              f"60 munud: {pawb_results['monthly_stats']['above_60min']} o ddysgwyr, " +
              f"100 munud: {pawb_results['monthly_stats']['above_100min']} o ddysgwyr, " +
              f"Cyfartaledd (pawb): {pawb_results['monthly_stats']['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {pawb_results['monthly_stats']['avg_above_3min']:.1f} munud")
        
        print(f"\n5 munud: {pawb_results['cumulative_stats']['above_5min']}")
        print(f"60 munud: {pawb_results['cumulative_stats']['above_60min']}")
        print(f"100 munud: {pawb_results['cumulative_stats']['above_100min']}")
        print(f"Cyfartaledd (pawb): {pawb_results['cumulative_stats']['avg_all']:.1f} munud")
        print(f"Cyfartaledd (dros 3 munud): {pawb_results['cumulative_stats']['avg_above_3min']:.1f} munud")
    
    # Young people stats (Iau group)
    if iau_results:
        print(f"\n5 munud: {iau_results['monthly_stats']['above_5min']}, " +
              f"60 munud: {iau_results['monthly_stats']['above_60min']}, " +
              f"100 munud: {iau_results['monthly_stats']['above_100min']}")
        print(f"Cyfartaledd: {iau_results['monthly_stats']['avg_all']:.1f}, " +
              f"Cyfartaledd (dros 3 munud): {iau_results['monthly_stats']['avg_above_3min']:.1f} munud")
    
    print(f"\n✅ Report generation complete!")
    
    # Offer Excel export
    # Get the newest report date from the file pairs
    newest_date = None
    for age_group, (older_file, newer_file, days_diff) in file_pairs.items():
        if newest_date is None or newer_file['date'] > newest_date:
            newest_date = newer_file['date']
    
    if newest_date:
        offer_excel_export(pawb_results, iau_results, newest_date)

def generate_last_two_months_all_groups(folder_path=None):
    """Generate report for last two months across all age groups"""
    
    print("🔍 Scanning for CSV files...")
    csv_files = find_matching_files(folder_path)
    
    if not csv_files:
        print("❌ No valid CSV files found.")
        return
    
    print(f"📁 Found {len(csv_files)} CSV files")
    
    # Group by age group
    groups = {}
    for file_info in csv_files:
        age_group = file_info['age_group']
        if age_group not in groups:
            groups[age_group] = []
        groups[age_group].append(file_info)
    
    # For each group, get the two most recent files
    pairs = {}
    for age_group, files in groups.items():
        if len(files) < 2:
            print(f"⚠️  Only {len(files)} file(s) found for {age_group} group - skipping")
            continue
        
        # Sort by date (newest first)
        files.sort(key=lambda x: x['date'], reverse=True)
        
        # Take the two most recent
        newer_file = files[0]
        older_file = files[1]
        days_diff = (newer_file['date'] - older_file['date']).days
        
        pairs[age_group] = (older_file, newer_file, days_diff)
    
    if not pairs:
        print("❌ No suitable file pairs found.")
        return
    
    print("\n📊 File pairs found:")
    for age_group, (older, newer, days_diff) in pairs.items():
        print(f"  {age_group}: {older['filename']} → {newer['filename']} ({days_diff} days apart)")
    
    print("\n=== ADRODDIAD CYMRAEG ===\n")
    
    # Process each age group and store results
    pawb_results = None
    iau_results = None
    
    for age_group, (older_file, newer_file, days_diff) in pairs.items():
        
        print(f"📈 Processing {age_group} group...")
        
        # Load and clean data
        older_data = clean_csv_data(older_file['path'])
        newer_data = clean_csv_data(newer_file['path'])
        
        # Merge the datasets
        combined_data = pd.merge(older_data, newer_data, on='email', how='outer', suffixes=('_old', '_new'))
        combined_data.fillna(0, inplace=True)
        
        # Calculate monthly usage (difference)
        combined_data['monthly_usage'] = combined_data['minutes_new'] - combined_data['minutes_old']
        
        # Calculate stats
        total_learners = len(combined_data)
        monthly_stats = calculate_usage_stats(combined_data, 'monthly_usage')
        cumulative_stats = calculate_usage_stats(combined_data, 'minutes_new')
        
        # Store results for later use
        if age_group == 'Pawb':
            pawb_results = {
                'total_learners': total_learners,
                'monthly_stats': monthly_stats,
                'cumulative_stats': cumulative_stats
            }
        elif age_group == 'Iau':
            iau_results = {
                'total_learners': total_learners,
                'monthly_stats': monthly_stats,
                'cumulative_stats': cumulative_stats
            }
        
        # Save combined data for reference
        output_filename = f'combined_{age_group}_{older_file["date"].strftime("%Y%m")}_to_{newer_file["date"].strftime("%Y%m")}.csv'
        output_path = get_output_path(output_filename, 'combined_data')
        combined_data.to_csv(output_path, index=False)
        print(f"💾 Data saved to: {output_path}")
    
    # Now display the Welsh report
    print("\n" + "="*50)
    print("📋 WELSH REPORT OUTPUT:")
    print("="*50)
    
    # Registration line
    if pawb_results and iau_results:
        print(f"Niferoedd wedi cofrestru wrth ddilyn y ddolen: {pawb_results['total_learners']}+{iau_results['total_learners']}")
    elif pawb_results:
        print(f"Niferoedd wedi cofrestru wrth ddilyn y ddolen: {pawb_results['total_learners']}")
    elif iau_results:
        print(f"Niferoedd wedi cofrestru wrth ddilyn y ddolen: {iau_results['total_learners']}")
    
    # Main stats (Pawb group)
    if pawb_results:
        print(f"\n=== PAWB ===")
        print(f"\nMONTHLY STATS:")
        print(f"5 munud: {pawb_results['monthly_stats']['above_5min']} o ddysgwyr, " +
              f"60 munud: {pawb_results['monthly_stats']['above_60min']} o ddysgwyr, " +
              f"100 munud: {pawb_results['monthly_stats']['above_100min']} o ddysgwyr, " +
              f"Cyfartaledd (pawb): {pawb_results['monthly_stats']['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {pawb_results['monthly_stats']['avg_above_3min']:.1f} munud")
        
        print(f"\nCUMULATIVE STATS:")
        print(f"5 munud: {pawb_results['cumulative_stats']['above_5min']}")
        print(f"60 munud: {pawb_results['cumulative_stats']['above_60min']}")
        print(f"100 munud: {pawb_results['cumulative_stats']['above_100min']}")
        print(f"Cyfartaledd (pawb): {pawb_results['cumulative_stats']['avg_all']:.1f} munud")
        print(f"Cyfartaledd (dros 3 munud): {pawb_results['cumulative_stats']['avg_above_3min']:.1f} munud")
    
    # Young people stats (Iau group)
    if iau_results:
        print(f"\n=== IAU ===")
        print(f"\nMONTHLY STATS:")
        print(f"5 munud: {iau_results['monthly_stats']['above_5min']}, " +
              f"60 munud: {iau_results['monthly_stats']['above_60min']}, " +
              f"100 munud: {iau_results['monthly_stats']['above_100min']}")
        print(f"Cyfartaledd: {iau_results['monthly_stats']['avg_all']:.1f}, " +
              f"Cyfartaledd (dros 3 munud): {iau_results['monthly_stats']['avg_above_3min']:.1f} munud")
        
        print(f"\nCUMULATIVE STATS:")
        print(f"5 munud: {iau_results['cumulative_stats']['above_5min']}")
        print(f"60 munud: {iau_results['cumulative_stats']['above_60min']}")
        print(f"100 munud: {iau_results['cumulative_stats']['above_100min']}")
        print(f"Cyfartaledd (pawb): {iau_results['cumulative_stats']['avg_all']:.1f} munud")
        print(f"Cyfartaledd (dros 3 munud): {iau_results['cumulative_stats']['avg_above_3min']:.1f} munud")
    
    print(f"\n✅ Report generation complete!")

def generate_three_month_comparison(folder_path=None):
    """Generate Welsh reports for two consecutive months (three files) for each age group"""
    
    print("🔍 Scanning for CSV files...")
    csv_files = find_matching_files(folder_path)
    
    if not csv_files:
        print("❌ No valid CSV files found.")
        return
    
    print(f"📁 Found {len(csv_files)} CSV files")
    
    # Find three-month file sets
    three_month_sets = find_three_month_files(csv_files)
    
    if not three_month_sets:
        print("❌ No suitable three-file sets found.")
        return
    
    print("\n📊 Three-month file sets found:")
    for age_group, (oldest, middle, newest, days_1, days_2) in three_month_sets.items():
        print(f"  {age_group}: {oldest['filename']} → {middle['filename']} → {newest['filename']}")
        print(f"    Period 1: {days_1} days, Period 2: {days_2} days")
    
    # Ask for confirmation
    response = confirm("\nProceed with two-month comparison? (y/n): ")
    if response.lower() != 'y':
        print("❌ Cancelled by user")
        return
    
    print("\n" + "="*60)
    print("=== ADRODDIAD CYMRAEG - CYMHARIAETH DWY FIS ===")
    print("="*60)
    
    # Collect results for Excel export
    # We'll organize by month (year-month), combining Pawb and Iau results
    # Use (year, month) tuple as key to group by month regardless of exact date
    period_results = {}  # {(year, month): {'pawb_results': ..., 'iau_results': ..., 'date': ...}}
    
    # Process each age group
    for age_group, (oldest_file, middle_file, newest_file, days_1, days_2) in three_month_sets.items():
        
        print(f"\n{'='*60}")
        print(f"📊 {age_group.upper()} GROUP")
        print(f"{'='*60}")
        
        # === PERIOD 1: Oldest to Middle ===
        print(f"\n--- MIS 1: {oldest_file['date'].strftime('%Y-%m-%d')} → {middle_file['date'].strftime('%Y-%m-%d')} ({days_1} diwrnod) ---")
        
        older_data_1 = clean_csv_data(oldest_file['path'])
        newer_data_1 = clean_csv_data(middle_file['path'])
        
        combined_data_1 = pd.merge(older_data_1, newer_data_1, on='email', how='outer', suffixes=('_old', '_new'))
        combined_data_1.fillna(0, inplace=True)
        combined_data_1['monthly_usage'] = combined_data_1['minutes_new'] - combined_data_1['minutes_old']
        
        total_learners_1 = len(combined_data_1)
        monthly_stats_1 = calculate_usage_stats(combined_data_1, 'monthly_usage')
        cumulative_stats_1 = calculate_usage_stats(combined_data_1, 'minutes_new')
        
        # Store results for period 1 - keyed by month
        period_1_date = middle_file['date']
        period_1_key = (period_1_date.year, period_1_date.month)
        if period_1_key not in period_results:
            period_results[period_1_key] = {'pawb_results': None, 'iau_results': None, 'date': period_1_date}
        
        results_1 = {
            'total_learners': total_learners_1,
            'monthly_stats': monthly_stats_1,
            'cumulative_stats': cumulative_stats_1
        }
        
        if age_group == 'Pawb':
            period_results[period_1_key]['pawb_results'] = results_1
            # Update date to the latest one for this month
            if period_1_date > period_results[period_1_key]['date']:
                period_results[period_1_key]['date'] = period_1_date
        else:
            period_results[period_1_key]['iau_results'] = results_1
        
        # Save combined data for period 1
        output_filename_1 = f'combined_{age_group}_period1_{oldest_file["date"].strftime("%Y%m")}_to_{middle_file["date"].strftime("%Y%m")}.csv'
        output_path_1 = get_output_path(output_filename_1, 'combined_data')
        combined_data_1.to_csv(output_path_1, index=False)
        print(f"💾 Data saved to: {output_path_1}")
        
        # Display Period 1 report
        print(f"\n📋 ADRODDIAD MIS 1:")
        print(f"Niferoedd wedi cofrestru: {total_learners_1}")
        print(f"\nYstadegau misol:")
        print(f"5 munud: {monthly_stats_1['above_5min']} o ddysgwyr, " +
              f"60 munud: {monthly_stats_1['above_60min']} o ddysgwyr, " +
              f"100 munud: {monthly_stats_1['above_100min']} o ddysgwyr")
        print(f"Cyfartaledd (pawb): {monthly_stats_1['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {monthly_stats_1['avg_above_3min']:.1f} munud")
        print(f"\nYstadegau cronnus:")
        print(f"5 munud: {cumulative_stats_1['above_5min']}, " +
              f"60 munud: {cumulative_stats_1['above_60min']}, " +
              f"100 munud: {cumulative_stats_1['above_100min']}")
        print(f"Cyfartaledd (pawb): {cumulative_stats_1['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {cumulative_stats_1['avg_above_3min']:.1f} munud")
        
        # === PERIOD 2: Middle to Newest ===
        print(f"\n--- MIS 2: {middle_file['date'].strftime('%Y-%m-%d')} → {newest_file['date'].strftime('%Y-%m-%d')} ({days_2} diwrnod) ---")
        
        older_data_2 = clean_csv_data(middle_file['path'])
        newer_data_2 = clean_csv_data(newest_file['path'])
        
        combined_data_2 = pd.merge(older_data_2, newer_data_2, on='email', how='outer', suffixes=('_old', '_new'))
        combined_data_2.fillna(0, inplace=True)
        combined_data_2['monthly_usage'] = combined_data_2['minutes_new'] - combined_data_2['minutes_old']
        
        total_learners_2 = len(combined_data_2)
        monthly_stats_2 = calculate_usage_stats(combined_data_2, 'monthly_usage')
        cumulative_stats_2 = calculate_usage_stats(combined_data_2, 'minutes_new')
        
        # Store results for period 2 - keyed by month
        period_2_date = newest_file['date']
        period_2_key = (period_2_date.year, period_2_date.month)
        if period_2_key not in period_results:
            period_results[period_2_key] = {'pawb_results': None, 'iau_results': None, 'date': period_2_date}
        
        results_2 = {
            'total_learners': total_learners_2,
            'monthly_stats': monthly_stats_2,
            'cumulative_stats': cumulative_stats_2
        }
        
        if age_group == 'Pawb':
            period_results[period_2_key]['pawb_results'] = results_2
            # Update date to the latest one for this month
            if period_2_date > period_results[period_2_key]['date']:
                period_results[period_2_key]['date'] = period_2_date
        else:
            period_results[period_2_key]['iau_results'] = results_2
        
        # Save combined data for period 2
        output_filename_2 = f'combined_{age_group}_period2_{middle_file["date"].strftime("%Y%m")}_to_{newest_file["date"].strftime("%Y%m")}.csv'
        output_path_2 = get_output_path(output_filename_2, 'combined_data')
        combined_data_2.to_csv(output_path_2, index=False)
        print(f"💾 Data saved to: {output_path_2}")
        
        # Display Period 2 report
        print(f"\n📋 ADRODDIAD MIS 2:")
        print(f"Niferoedd wedi cofrestru: {total_learners_2}")
        print(f"\nYstadegau misol:")
        print(f"5 munud: {monthly_stats_2['above_5min']} o ddysgwyr, " +
              f"60 munud: {monthly_stats_2['above_60min']} o ddysgwyr, " +
              f"100 munud: {monthly_stats_2['above_100min']} o ddysgwyr")
        print(f"Cyfartaledd (pawb): {monthly_stats_2['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {monthly_stats_2['avg_above_3min']:.1f} munud")
        print(f"\nYstadegau cronnus:")
        print(f"5 munud: {cumulative_stats_2['above_5min']}, " +
              f"60 munud: {cumulative_stats_2['above_60min']}, " +
              f"100 munud: {cumulative_stats_2['above_100min']}")
        print(f"Cyfartaledd (pawb): {cumulative_stats_2['avg_all']:.1f} munud, " +
              f"Cyfartaledd (dros 3 munud): {cumulative_stats_2['avg_above_3min']:.1f} munud")
    
    print(f"\n{'='*60}")
    print(f"✅ Two-month comparison report complete!")
    print(f"{'='*60}")
    
    # Convert period_results to list format for export
    # Sort by the (year, month) key to ensure chronological order
    periods_data = [
        {
            'date': data['date'],
            'pawb_results': data['pawb_results'],
            'iau_results': data['iau_results']
        }
        for key, data in sorted(period_results.items())
    ]
    
    # Offer Excel export
    offer_multi_month_excel_export(periods_data)

# Alternative: Manual file selection (if you prefer to specify files)
def generate_manual_welsh_report(older_file, newer_file):
    """Generate report from two specific files"""
    
    # Extract info from files
    older_date, older_age = extract_date_and_age_group(older_file)
    newer_date, newer_age = extract_date_and_age_group(newer_file)
    
    # Validate that we have valid dates
    if older_date is None:
        print(f"❌ Could not extract date from older file: {older_file}")
        return
    if newer_date is None:
        print(f"❌ Could not extract date from newer file: {newer_file}")
        return
    
    if older_age != newer_age:
        print(f"⚠️  Warning: Age groups don't match ({older_age} vs {newer_age})")
        response = confirm("Continue anyway? (y/n): ")
        if response != 'y':
            return
    
    age_group = older_age
    days_diff = (newer_date - older_date).days
    
    print(f"\n📊 Processing {age_group} group ({older_date.strftime('%Y-%m-%d')} → {newer_date.strftime('%Y-%m-%d')}, {days_diff} days)")
    
    # Clean and process data
    older_data = clean_csv_data(older_file)
    newer_data = clean_csv_data(newer_file)
    
    # Merge the datasets
    combined_data = pd.merge(older_data, newer_data, on='email', how='outer', suffixes=('_old', '_new'))
    combined_data.fillna(0, inplace=True)
    
    # Calculate monthly usage (difference)
    combined_data['monthly_usage'] = combined_data['minutes_new'] - combined_data['minutes_old']
    
    # Calculate stats
    total_learners = len(combined_data)
    monthly_stats = calculate_usage_stats(combined_data, 'monthly_usage')
    cumulative_stats = calculate_usage_stats(combined_data, 'minutes_new')
    
    # Save combined data
    output_filename = f'combined_{age_group}_{older_date.strftime("%Y%m")}_to_{newer_date.strftime("%Y%m")}.csv'
    output_path = get_output_path(output_filename, 'combined_data')
    combined_data.to_csv(output_path, index=False)
    print(f"💾 Data saved to: {output_path}")
    
    # Display Welsh report
    print("\n" + "="*50)
    print("📋 WELSH REPORT OUTPUT:")
    print("="*50)
    
    print(f"\nNiferoedd wedi cofrestru wrth ddilyn y ddolen: {total_learners}")
    
    # Monthly stats
    print(f"\n5 munud: {monthly_stats['above_5min']} o ddysgwyr, " +
          f"60 munud: {monthly_stats['above_60min']} o ddysgwyr, " +
          f"100 munud: {monthly_stats['above_100min']} o ddysgwyr, " +
          f"Cyfartaledd (pawb): {monthly_stats['avg_all']:.1f} munud, " +
          f"Cyfartaledd (dros 3 munud): {monthly_stats['avg_above_3min']:.1f} munud")
    
    # Cumulative stats
    print(f"\n5 munud: {cumulative_stats['above_5min']}")
    print(f"60 munud: {cumulative_stats['above_60min']}")
    print(f"100 munud: {cumulative_stats['above_100min']}")
    print(f"Cyfartaledd (pawb): {cumulative_stats['avg_all']:.1f} munud")
    print(f"Cyfartaledd (dros 3 munud): {cumulative_stats['avg_above_3min']:.1f} munud")
    
    print(f"\n✅ Report generation complete!")
    
    # Offer Excel export
    results = {
        'total_learners': total_learners,
        'monthly_stats': monthly_stats,
        'cumulative_stats': cumulative_stats
    }
    
    if age_group == 'Pawb':
        offer_excel_export(results, None, newer_date)
    else:
        offer_excel_export(None, results, newer_date)

# Main execution
if __name__ == "__main__":
    # Check for command line arguments
    parser = argparse.ArgumentParser(
        description='🏴󠁧󠁢󠁷󠁬󠁳󠁿 Welsh Education Report Generator',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python welsh_report_generator.py                          # Interactive mode
  python welsh_report_generator.py --auto -y                # Auto single-month, no prompts
  python welsh_report_generator.py --three-month -y         # Auto two-month comparison, no prompts
  python welsh_report_generator.py --three-month -y -f reports_raw -t template.xlsx
  python welsh_report_generator.py --merge --group pawb --date 11.07.25 file1.csv file2.csv
        """
    )
    
    parser.add_argument('--merge', action='store_true',
                        help='Merge multiple CSV files into one')
    parser.add_argument('--group', '-g', choices=['pawb', 'iau'],
                        help='Group name for merge (pawb or iau)')
    parser.add_argument('--date', '-d',
                        help='Collection date for merge (DD.MM.YY or DD.MM.YYYY format)')
    parser.add_argument('--output', '-o',
                        help='Output directory for merged file')
    parser.add_argument('--auto', action='store_true',
                        help='Non-interactive: auto-detect files and generate report')
    parser.add_argument('--three-month', action='store_true',
                        help='Three-month comparison mode (two periods)')
    parser.add_argument('--yes', '-y', action='store_true',
                        help='Skip all confirmation prompts (auto-accept)')
    parser.add_argument('--template', '-t',
                        help='Path to Excel template file')
    parser.add_argument('--folder', '-f',
                        help='Folder to scan for CSV files')
    parser.add_argument('files', nargs='*',
                        help='Files to merge (when using --merge with --group and --date)')
    
    args = parser.parse_args()
    
    # Store flags globally so functions can check them
    _update_globals(getattr(args, 'yes', False), getattr(args, 'template', None))

    if args.merge:
        if args.group and args.date and args.files:
            # Command line merge mode
            try:
                merge_csv_files(args.files, args.group, args.date, args.output)
            except Exception as e:
                print(f"❌ Error: {e}")
                sys.exit(1)
        else:
            # Interactive merge mode
            interactive_merge()
    elif getattr(args, 'auto', False) or getattr(args, 'three_month', False):
        # Non-interactive mode
        folder = getattr(args, 'folder', None)
        if getattr(args, 'three_month', False):
            generate_three_month_comparison(folder)
        else:
            generate_automatic_welsh_report(folder)
    else:
        # Original interactive mode
        print("🏴󠁧󠁢󠁷󠁬󠁳󠁿 Welsh Education Report Generator")
        print("=" * 40)

        choice = input("Choose mode:\n1. Automatic (scan folder for files - single month)\n2. Manual (specify two files)\n3. Three-month comparison (both groups, two periods)\n4. Merge CSV files\nEnter choice (1/2/3/4): ")

        if choice == "1":
            folder = input("Enter folder path (or press Enter for auto-detect): ").strip()
            generate_automatic_welsh_report(folder if folder else None)

        elif choice == "2":
            older = input("Enter path to older file: ").strip()
            newer = input("Enter path to newer file: ").strip()
            generate_manual_welsh_report(older, newer)

        elif choice == "3":
            folder = input("Enter folder path (or press Enter for auto-detect): ").strip()
            generate_three_month_comparison(folder if folder else None)

        elif choice == "4":
            interactive_merge()

        else:
            print("Invalid choice. Please run again and select 1, 2, 3, or 4.")