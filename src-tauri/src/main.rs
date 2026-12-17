// OpenMat som desktop-app: et vindue med web/-mappen, plus læs og skriv af .omat-filer.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| e.to_string())
}

/// Filen appen blev åbnet med (dobbeltklik på en .omat-fil på Windows og Linux).
#[tauri::command]
fn opened_file() -> Option<String> {
    std::env::args().skip(1).find(|a| a.to_lowercase().ends_with(".omat"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_file, write_file, opened_file])
        .run(tauri::generate_context!())
        .expect("OpenMat kunne ikke starte");
}
