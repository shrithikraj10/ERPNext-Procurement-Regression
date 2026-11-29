require("dotenv").config();

module.exports = {
    default: {
        paths: ["features/**/*.feature"],
        requireModule: ["tsx/cjs"],
        require: [
            "support/world.ts",
            "support/hooks.ts",
            "step-definitions/**/*.ts"
        ],
        format: ["progress"]
    }
};
