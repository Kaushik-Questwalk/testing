const { ObjectId } = require("mongodb");

function createUserRole() {
  const superAdminRoleId = new ObjectId();
  const companyRoleId = new ObjectId();

  const roles = [
    {
      _id: superAdminRoleId,
      title: "superAdmin",
      status: "Active",
    },
    {
      _id: companyRoleId,
      title: "company",
      status: "Active",
    },
  ];

  return { roles, superAdminRoleId, companyRoleId };
}

module.exports = { createUserRole };
