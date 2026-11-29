module.exports = {
  preset: "jest-expo/node",
  testMatch: ["<rootDir>/src/**/*.test.ts"],
  modulePathIgnorePatterns: ["<rootDir>/legacy/"],
};
