function createPermission(superAdminRoleId) {
  return {
    roleId: `${superAdminRoleId}`,
    superadmin: "1",
    User: ["AddUser", "ViewUser", "EditUser", "DeleteUser"],
    UserRole: [
      "AddRole",
      "ViewRole",
      "EditRole",
      "DeleteRole",
    ],
    Media: ["DeleteMedia", "EditMedia", "AddMedia", "ViewMedia"],
    Display: [
      "AddDisplay",
      "ViewDisplay",
      "EditDisplay",
      "DeleteDisplay",
      "AssignLayout",
    ],
    Layouts: ["ViewLayouts", "CreateLayouts", "EditLayouts", "DeleteLayouts"],
    Schedules: [
      "ViewSchedules",
      "CreateSchedules",
      "EditSchedules",
      "DeleteSchedules",
    ],
    Playlists: [
      "AddPlaylists",
      "ViewPlaylists",
      "EditPlaylists",
      "DeletePlaylists",
      "AssignPlaylists",
    ],
    Groups: ["AddGroups", "ViewGroups", "EditGroups", "DeleteGroups"],
    Tickers: ["AddTickers", "ViewTickers", "EditTickers", "DeleteTickers"],
    Permissions: ["AddPermissions", "ViewPermissions", "EditPermissions", "DeletePermissions"],
    Reports: ["DownloadReports", "ViewReports"],
    Settings: ["ViewSettings", "ManageSettings"],
    // roleDetails: {
    //   _id: `${superAdminRoleId}`,
    //   title: "superAdmin",
    //   status: "Active",
    // },
  };
}

module.exports = { createPermission };