const express = require('express');
const mediaRoutes = require('./media');
const clientsRoutes = require('./clients');
const layoutsRoutes = require('./layouts');
const playlistsRoutes = require('./playlists');
const groupsRoutes = require('./grouplist');
const schedulesRoutes = require('./schedules');
const uftServerRoutes = require('./uploadFilesToServer');
const uploadFilesTicker = require('./uploadFilesTicker');
const userRoutes = require('./user');
const userRolesRoutes = require('./userRoles');
const permissionRoutes = require('./permissionRoutes');
const loginRoutes = require('./userLogin');
const appSettingRoutes = require('./appSetting');
const segmentPlayList = require('./segmentPlaylists');
const userSetting = require("./userSetting")
const clientsLogs = require('./clientsLogs');

const router = express.Router();

// Core routes
router.use('/media', mediaRoutes);
router.use('/clients', clientsRoutes);
router.use('/layouts', layoutsRoutes);
router.use('/playlists', playlistsRoutes);
router.use('/groups', groupsRoutes);
router.use('/segmentPlaylists', segmentPlayList);
router.use('/schedules', schedulesRoutes);
router.use('/upload-files', uftServerRoutes);
router.use('/tickers', uploadFilesTicker);
router.use('/usersetting', userSetting);
router.use('/clientsLogs', clientsLogs);


// Auth & User Management
router.use('/users', userRoutes);
router.use('/roles', userRolesRoutes);
router.use('/permissions', permissionRoutes);
router.use('/auth/login', loginRoutes);

// App settings
router.use('/settings', appSettingRoutes);

// Catch-all 404 handler
router.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

module.exports = router;
