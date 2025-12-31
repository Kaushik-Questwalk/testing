function createUser({ superAdminRoleId, companyRoleId, superAdminPasswordHash, userPasswordHash }) {
  return [
    {
      username: "questwalk",
      phone: "9599864804",
      password: superAdminPasswordHash,
      email: "rahul@questwalk.com",
      superadmin: "1",
      role: superAdminRoleId,
      roleDetails: {
        _id: superAdminRoleId,
        title: "superAdmin",
        status: "Active",
      },
      status: "ACTIVE",
    },
    {
      username: "testuser",
      phone: "9599864805",
      password: userPasswordHash,
      email: "testuser@questwalk.com",
      companyadmin: "1",
      role: companyRoleId,
      roleDetails: {
        _id: companyRoleId,
        title: "company",
        status: "Active",
      },
      status: "ACTIVE",
    },
  ];
}

module.exports = { createUser };
