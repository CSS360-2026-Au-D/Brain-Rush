
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

describe("Activity XP", function () {
    let db;
    let getXP;
    let awardActivityXP;
    let temporaryFolder;

    before(function () {
        const projectFolder = process.cwd();

        temporaryFolder = fs.mkdtempSync(
            path.join(os.tmpdir(), "brain-rush-activity-")
        );

        const storagePath = path.join(
            projectFolder, "src/xp/xpStorage.js"
        );

        const managerPath = path.join(
            projectFolder, "src/xp/xpManager.js"
        );

        const activityPath = path.join(
            projectFolder, "src/xp/activityXP.js"
        );

        process.chdir(temporaryFolder);

        try {
            delete require.cache[require.resolve(storagePath)];
            delete require.cache[require.resolve(managerPath)];
            delete require.cache[require.resolve(activityPath)];

            ({ db, getXP } = require(storagePath));
            ({ awardActivityXP } = require(activityPath));
        } finally {
            process.chdir(projectFolder);
        }
    });


    after(function () {
        if (db) db.close();

        // Clear cached modules that may still hold the closed database.
        delete require.cache[require.resolve("../src/xp/xpStorage.js")];
        delete require.cache[require.resolve("../src/xp/xpManager.js")];
        delete require.cache[require.resolve("../src/xp/activityXP.js")];

        if (temporaryFolder) {
            fs.rmSync(temporaryFolder, {
                recursive: true,
                force: true
            });
        }
    });

    it("awards 5 XP for the first message", function () {
        const result = awardActivityXP("server", "user1", 0);

        assert.equal(result.xp, 5);
        assert.equal(getXP("server", "user1"), 5);
    });

    it("rejects additional XP during cooldown", function () {
        awardActivityXP("server", "user2", 0);

        const result = awardActivityXP(
            "server", "user2", 59000
        );

        assert.equal(result, null);
        assert.equal(getXP("server", "user2"), 5);
    });

    it("awards XP after the cooldown expires", function () {
        awardActivityXP("server", "user3", 0);

        const result = awardActivityXP(
            "server", "user3", 60000
        );

        assert.equal(result.xp, 10);
    });

    it("keeps cooldowns independent between servers", function () {
        awardActivityXP("server-A", "user4", 0);
        awardActivityXP("server-B", "user4", 1000);

        assert.equal(getXP("server-A", "user4"), 5);
        assert.equal(getXP("server-B", "user4"), 5);
    });

    it("keeps cooldowns independent between users", function () {
        awardActivityXP("server", "user5", 0);
        awardActivityXP("server", "user6", 1000);

        assert.equal(getXP("server", "user5"), 5);
        assert.equal(getXP("server", "user6"), 5);
    });
});
