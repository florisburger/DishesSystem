const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'dishes.db');
let db;

async function init() {
  // Ensure data directory exists
  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const SQL = await initSqlJs();

  // Load existing database or create new one
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT DEFAULT 'folder',
      parent_id INTEGER,
      department_id INTEGER NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES folders(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
    )
  `);

  // Migrations for existing databases
  try {
    db.run("ALTER TABLE folders ADD COLUMN icon TEXT DEFAULT 'folder'");
    saveDatabase();
  } catch (e) {
    // Column already exists, ignore
  }

  try {
    db.run("ALTER TABLE folders ADD COLUMN parent_id INTEGER");
    saveDatabase();
  } catch (e) {
    // Column already exists, ignore
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS dishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      notes TEXT,
      image_path TEXT,
      folder_id INTEGER NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE
    )
  `);

  // Insert default departments if they don't exist
  const existing = db.exec("SELECT COUNT(*) as count FROM departments");
  if (existing[0].values[0][0] === 0) {
    db.run("INSERT INTO departments (name, slug) VALUES ('Kitchen', 'kitchen')");
    db.run("INSERT INTO departments (name, slug) VALUES ('Bar', 'bar')");
  }

  saveDatabase();
  console.log('Database initialized');
}

function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

function getDb() {
  return db;
}

// Helper to convert sql.js result to array of objects
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);

  const results = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    results.push(row);
  }
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results[0] || null;
}

function runQuery(sql, params = []) {
  db.run(sql, params);
  saveDatabase();
  return db.getRowsModified ? db.getRowsModified() : 0;
}

function getLastInsertId() {
  const result = db.exec("SELECT last_insert_rowid() as id");
  return result[0].values[0][0];
}

// Department functions
function getDepartments() {
  return queryAll('SELECT * FROM departments');
}

function getDepartmentBySlug(slug) {
  return queryOne('SELECT * FROM departments WHERE slug = ?', [slug]);
}

// Folder functions
function getRootFoldersByDepartment(departmentId) {
  return queryAll('SELECT * FROM folders WHERE department_id = ? AND (parent_id IS NULL OR parent_id = 0) ORDER BY sort_order, name', [departmentId]);
}

function getSubfolders(parentId) {
  return queryAll('SELECT * FROM folders WHERE parent_id = ? ORDER BY sort_order, name', [parentId]);
}

function getFolderById(id) {
  return queryOne('SELECT * FROM folders WHERE id = ?', [id]);
}

// Get breadcrumb path from a folder back to root
function getFolderBreadcrumb(folderId) {
  const breadcrumb = [];
  let currentId = folderId;

  while (currentId) {
    const folder = getFolderById(currentId);
    if (!folder) break;
    breadcrumb.unshift({ id: folder.id, name: folder.name, icon: folder.icon });
    currentId = folder.parent_id;
  }

  return breadcrumb;
}

function createFolder(name, departmentId, icon = 'folder', parentId = null) {
  runQuery('INSERT INTO folders (name, icon, department_id, parent_id) VALUES (?, ?, ?, ?)', [name, icon, departmentId, parentId]);
  return getLastInsertId();
}

function updateFolder(id, name, icon) {
  if (icon !== undefined) {
    runQuery('UPDATE folders SET name = ?, icon = ? WHERE id = ?', [name, icon, id]);
  } else {
    runQuery('UPDATE folders SET name = ? WHERE id = ?', [name, id]);
  }
}

function deleteFolder(id) {
  // Recursively delete subfolders first
  const subfolders = getSubfolders(id);
  subfolders.forEach(subfolder => {
    deleteFolder(subfolder.id);
  });

  // Delete associated dish images
  const dishes = queryAll('SELECT image_path FROM dishes WHERE folder_id = ?', [id]);
  dishes.forEach(dish => {
    if (dish.image_path) {
      const imagePath = path.join(__dirname, 'public', dish.image_path);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }
  });
  runQuery('DELETE FROM dishes WHERE folder_id = ?', [id]);
  runQuery('DELETE FROM folders WHERE id = ?', [id]);
}

// Dish functions
function getDishesByFolder(folderId) {
  return queryAll('SELECT * FROM dishes WHERE folder_id = ? ORDER BY sort_order, name', [folderId]);
}

function getDishById(id) {
  return queryOne('SELECT * FROM dishes WHERE id = ?', [id]);
}

function createDish(name, notes, imagePath, folderId) {
  runQuery('INSERT INTO dishes (name, notes, image_path, folder_id) VALUES (?, ?, ?, ?)', [name, notes, imagePath, folderId]);
  return getLastInsertId();
}

function updateDish(id, name, notes, imagePath) {
  if (imagePath !== undefined) {
    runQuery('UPDATE dishes SET name = ?, notes = ?, image_path = ? WHERE id = ?', [name, notes, imagePath, id]);
  } else {
    runQuery('UPDATE dishes SET name = ?, notes = ? WHERE id = ?', [name, notes, id]);
  }
}

function deleteDish(id) {
  const dish = getDishById(id);
  if (dish && dish.image_path) {
    const imagePath = path.join(__dirname, 'public', dish.image_path);
    if (fs.existsSync(imagePath)) {
      fs.unlinkSync(imagePath);
    }
  }
  runQuery('DELETE FROM dishes WHERE id = ?', [id]);
}

module.exports = {
  init,
  getDb,
  getDepartments,
  getDepartmentBySlug,
  getRootFoldersByDepartment,
  getSubfolders,
  getFolderById,
  getFolderBreadcrumb,
  createFolder,
  updateFolder,
  deleteFolder,
  getDishesByFolder,
  getDishById,
  createDish,
  updateDish,
  deleteDish
};
