import json
import sys
import re

def clean_text(text):
    # Remove all comment lines
    lines = text.split('\n')
    cleaned_lines = [line for line in lines if not line.strip().startswith('//')]
    return '\n'.join(cleaned_lines)

def get_formatting_symbols(text):
    # Clean the text first
    text = clean_text(text)
    
    # Define all special formatting symbols to look for
    patterns = [
        r'#(?:<[^>]+>)?',  # Matches both # and #<id>
        r'\{[^}]*\}',      # Matches {something}
        r'%(?:fork)?',     # Matches both % and %fork
        r'\*',             # Matches *
        r'\^',             # Matches ^
        r'\$[0-5bcdeknpqrtvy]',  # Matches $0-$5 and other $ commands
        r'%revealtaste'    # Matches %revealtaste
    ]
    
    # Combine all patterns
    combined_pattern = '|'.join(patterns)
    
    # Find all matches and return them
    return re.findall(combined_pattern, text)

def strip_comments(json_str):
    # Remove // comments
    lines = []
    for line in json_str.split('\n'):
        # Remove everything after //
        line = re.sub(r'//.*$', '', line)
        if line.strip():
            lines.append(line)
    return '\n'.join(lines)

def compare_files(file1_path, file2_path):
    try:
        # Load both JSON files and strip comments before parsing 
        with open(file1_path, 'r', encoding='utf-8') as f1:
            data1 = json.loads(strip_comments(f1.read()))
        with open(file2_path, 'r', encoding='utf-8') as f2:
            data2 = json.loads(strip_comments(f2.read()))
            
        # Track differences
        differences = []
        
        # Compare formatting symbols in each value
        for key in data1:
            if key in data2:
                value1 = data1[key]
                value2 = data2[key]
                
                if isinstance(value1, dict) or isinstance(value2, dict):
                    continue  # Ignore non-value entries
                
                symbols1 = get_formatting_symbols(str(value1))
                symbols2 = get_formatting_symbols(str(value2))
                
                if len(symbols1) != len(symbols2):
                    differences.append({
                        'key': key,
                        'file1': (file1_path, symbols1),
                        'file2': (file2_path, symbols2)
                    })
        
        # Print results
        if differences:
            print(f"\nFound {len(differences)} entries with different formatting:")
            for diff in differences:
                print(f"\nKey: {diff['key']}")
                print(f"{diff['file1'][0]}: {diff['file1'][1]}")
                print(f"{diff['file2'][0]}: {diff['file2'][1]}")
        else:
            print("\nNo formatting differences found!")
            
    except FileNotFoundError as e:
        print(f"Error: Could not find file - {e}")
    except json.JSONDecodeError as e:
        print(f"Error: Invalid JSON format - {e}")
    except Exception as e:
        print(f"Error: {e}")

def main():
    if len(sys.argv) != 3:
        print("Usage: python compareDialogueFormatting.py <file1.json> <file2.json>")
        sys.exit(1)
    
    compare_files(sys.argv[1], sys.argv[2])
    # Keep the window open by waiting for user input
    input("\nPress Enter to close...")

if __name__ == "__main__":
    main()