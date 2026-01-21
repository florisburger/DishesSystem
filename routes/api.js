const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../database');

const router = express.Router();

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Auth middleware for API routes that modify data
const requireAuth = (req, res, next) => {
  if (req.session && req.session.authenticated) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
};

// Get all departments
router.get('/departments', (req, res) => {
  try {
    const departments = db.getDepartments();
    res.json(departments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get department by slug
router.get('/departments/:slug', (req, res) => {
  try {
    const department = db.getDepartmentBySlug(req.params.slug);
    if (!department) {
      return res.status(404).json({ error: 'Department not found' });
    }
    res.json(department);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get root folders by department
router.get('/departments/:slug/folders', (req, res) => {
  try {
    const department = db.getDepartmentBySlug(req.params.slug);
    if (!department) {
      return res.status(404).json({ error: 'Department not found' });
    }
    const folders = db.getRootFoldersByDepartment(department.id);
    res.json(folders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single folder with its contents (subfolders + dishes)
router.get('/folders/:id', (req, res) => {
  try {
    const folder = db.getFolderById(req.params.id);
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found' });
    }
    const subfolders = db.getSubfolders(req.params.id);
    const dishes = db.getDishesByFolder(req.params.id);
    const breadcrumb = db.getFolderBreadcrumb(req.params.id);
    res.json({ folder, subfolders, dishes, breadcrumb });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get subfolders of a folder
router.get('/folders/:id/subfolders', (req, res) => {
  try {
    const subfolders = db.getSubfolders(req.params.id);
    res.json(subfolders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get dishes by folder
router.get('/folders/:id/dishes', (req, res) => {
  try {
    const dishes = db.getDishesByFolder(req.params.id);
    res.json(dishes);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create folder
router.post('/folders', requireAuth, (req, res) => {
  try {
    const { name, icon, departmentSlug, parentId } = req.body;
    if (!name || !departmentSlug) {
      return res.status(400).json({ error: 'Name and department are required' });
    }
    const department = db.getDepartmentBySlug(departmentSlug);
    if (!department) {
      return res.status(404).json({ error: 'Department not found' });
    }
    const id = db.createFolder(name, department.id, icon || 'folder', parentId || null);
    res.json({ id, name, icon: icon || 'folder', department_id: department.id, parent_id: parentId || null });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update folder
router.put('/folders/:id', requireAuth, (req, res) => {
  try {
    const { name, icon } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }
    db.updateFolder(req.params.id, name, icon);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete folder
router.delete('/folders/:id', requireAuth, (req, res) => {
  try {
    db.deleteFolder(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single dish
router.get('/dishes/:id', (req, res) => {
  try {
    const dish = db.getDishById(req.params.id);
    if (!dish) {
      return res.status(404).json({ error: 'Dish not found' });
    }
    res.json(dish);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create dish
router.post('/dishes', requireAuth, upload.single('image'), (req, res) => {
  try {
    const { name, notes, folderId } = req.body;
    if (!name || !folderId) {
      return res.status(400).json({ error: 'Name and folder are required' });
    }
    const imagePath = req.file ? '/uploads/' + req.file.filename : null;
    const id = db.createDish(name, notes || '', imagePath, folderId);
    res.json({ id, name, notes, image_path: imagePath, folder_id: folderId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update dish
router.put('/dishes/:id', requireAuth, upload.single('image'), (req, res) => {
  try {
    const { name, notes } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const existingDish = db.getDishById(req.params.id);
    if (!existingDish) {
      return res.status(404).json({ error: 'Dish not found' });
    }

    let imagePath;
    if (req.file) {
      // Delete old image if exists
      if (existingDish.image_path) {
        const oldImagePath = path.join(__dirname, '..', 'public', existingDish.image_path);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }
      imagePath = '/uploads/' + req.file.filename;
    }

    db.updateDish(req.params.id, name, notes || '', imagePath);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete dish
router.delete('/dishes/:id', requireAuth, (req, res) => {
  try {
    db.deleteDish(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
