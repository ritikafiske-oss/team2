jest.mock("../src/models/Url", () => ({
    validateUser: jest.fn(),
    isCodeTaken: jest.fn(),
    create: jest.fn(),
    findAuthorizedById: jest.fn(),
    findAuthorizedByShortCode: jest.fn(),
    findAllAuthorized: jest.fn(),
    updateAuthorized: jest.fn(),
    deleteAuthorized: jest.fn(),
    toggleAuthorized: jest.fn()
}));

jest.mock("../src/utils/codeGenerator", () => ({
    generateShortCode: jest.fn()
}));

jest.mock("../src/utils/qrGenerator", () => ({
    deleteQRFile: jest.fn()
}));

jest.mock("../src/config/logger", () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
}));

const Url = require("../src/models/Url");

const {
    generateShortCode
} = require("../src/utils/codeGenerator");

const {
    shortenUrl,
    getUrlDetails,
    getUserUrls,
    updateUrl,
    deleteUrl,
    toggleUrlStatus
} = require("../src/controllers/urlController");

// ==========================================
// SHORT CODE COLLISION AND REGENERATION
// ==========================================

describe("Short Code Collision and Regeneration", () => {

    let req;
    let res;

    beforeEach(() => {

        jest.resetAllMocks();

        req = {
            user: {
                id: 4,
                username: "superadmin",
                role: "superadmin"
            },
            apiKeyId: 1,
            authType: "api_key",
            requestId: "collision-test",
            body: {
                original_url: "https://www.example.com",
                title: "Collision Test"
            }
        };

        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis()
        };

        Url.create.mockResolvedValue(100);

        Url.findAuthorizedById.mockImplementation(async () => {
            const calls = Url.create.mock.calls;
            const created = calls[calls.length - 1][0];

            return {
                id: 100,
                ...created,
                created_at: new Date()
            };
        });
    });

    // TEST 1: Unique code on first attempt

    test("Creates URL when first code is unique", async () => {

        generateShortCode.mockReturnValue("ABC123");

        Url.isCodeTaken.mockResolvedValue(false);

        await shortenUrl(req, res);

        expect(generateShortCode).toHaveBeenCalledTimes(1);

        expect(Url.isCodeTaken).toHaveBeenCalledWith("ABC123");

        expect(Url.create).toHaveBeenCalledTimes(1);

        expect(res.status).toHaveBeenCalledWith(201);

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                success: true,
                data: expect.objectContaining({
                    short_code: "ABC123"
                })
            })
        );
    });

    // TEST 2: Duplicate code followed by unique code

    test("Regenerates code after detecting a duplicate", async () => {

        generateShortCode
            .mockReturnValueOnce("ETY737")
            .mockReturnValueOnce("XYZ456");

        Url.isCodeTaken
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(false);

        await shortenUrl(req, res);

        expect(generateShortCode).toHaveBeenCalledTimes(2);

        expect(Url.isCodeTaken)
            .toHaveBeenNthCalledWith(1, "ETY737");

        expect(Url.isCodeTaken)
            .toHaveBeenNthCalledWith(2, "XYZ456");

        expect(Url.create).toHaveBeenCalledTimes(1);

        expect(Url.create).toHaveBeenCalledWith(
            expect.objectContaining({
                short_code: "XYZ456",
                user_id: 4
            })
        );

        expect(res.status).toHaveBeenCalledWith(201);
    });

    // TEST 3: Multiple consecutive collisions

    test("Retries after multiple duplicate codes", async () => {

        generateShortCode
            .mockReturnValueOnce("ETY737")
            .mockReturnValueOnce("ZSQ108")
            .mockReturnValueOnce("FIB250")
            .mockReturnValueOnce("DEF789");

        Url.isCodeTaken
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(false);

        await shortenUrl(req, res);

        expect(generateShortCode).toHaveBeenCalledTimes(4);

        expect(Url.isCodeTaken).toHaveBeenCalledTimes(4);

        expect(Url.create).toHaveBeenCalledTimes(1);

        expect(Url.create).toHaveBeenCalledWith(
            expect.objectContaining({
                short_code: "DEF789"
            })
        );

        expect(res.status).toHaveBeenCalledWith(201);
    });

    // TEST 4: Maximum retry limit

    test("Returns 503 after 10 unsuccessful attempts", async () => {

        generateShortCode.mockReturnValue("ETY737");

        Url.isCodeTaken.mockResolvedValue(true);

        await shortenUrl(req, res);

        expect(generateShortCode).toHaveBeenCalledTimes(10);

        expect(Url.isCodeTaken).toHaveBeenCalledTimes(10);

        expect(Url.create).not.toHaveBeenCalled();

        expect(res.status).toHaveBeenCalledWith(503);

        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Unable to generate short code. Please try again."
        });
    });

    // TEST 5: Database duplicate-entry error

    test("Regenerates code after database duplicate-entry error", async () => {

        generateShortCode
            .mockReturnValueOnce("ABC123")
            .mockReturnValueOnce("XYZ456");

        Url.isCodeTaken.mockResolvedValue(false);

        const duplicateError = new Error("Duplicate entry");

        duplicateError.code = "ER_DUP_ENTRY";

        Url.create
            .mockRejectedValueOnce(duplicateError)
            .mockResolvedValueOnce(100);

        await shortenUrl(req, res);

        expect(generateShortCode).toHaveBeenCalledTimes(2);

        expect(Url.create).toHaveBeenCalledTimes(2);

        expect(Url.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                short_code: "XYZ456"
            })
        );

        expect(res.status).toHaveBeenCalledWith(201);
    });

});

// ==========================================
// ROLE-BASED URL RESPONSE TESTING
// ==========================================

describe("Role-Based URL Response Filtering", () => {

    let req;
    let res;
    let mockUrl;

    beforeEach(() => {

        jest.resetAllMocks();

        mockUrl = {
            id: 100,
            user_id: 30,
            original_url: "https://www.example.com",
            short_code: "ABC123",
            custom_alias: null,
            title: "Role-Based Testing",
            description: "Testing internal ID visibility",
            click_count: 0,
            is_active: true,
            expires_at: null,
            qr_code_path: null,
            created_at: new Date(),
            updated_at: new Date()
        };

        req = {
            user: {
                id: 30,
                username: "normaluser",
                role: "user"
            },
            apiKeyId: 1,
            authType: "api_key",
            requestId: "role-response-test",
            params: {
                shortCode: "ABC123"
            },
            body: {
                original_url: "https://www.example.com",
                title: "Role-Based Testing",
                description: "Testing internal ID visibility"
            }
        };

        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis()
        };

        generateShortCode.mockReturnValue("ABC123");

        Url.isCodeTaken.mockResolvedValue(false);

        Url.create.mockResolvedValue(100);

        Url.findAuthorizedById.mockImplementation(
            async () => ({
                ...mockUrl,
                user_id: req.user.id
            })
        );

        Url.findAuthorizedByShortCode
            .mockResolvedValue(mockUrl);

        Url.findAllAuthorized
            .mockResolvedValue([mockUrl]);

        Url.updateAuthorized.mockResolvedValue(1);

        Url.toggleAuthorized.mockResolvedValue(1);

        Url.deleteAuthorized.mockResolvedValue({
            id: 100,
            qr_code_path: null
        });
    });

    // ==========================================
    // HELPER FUNCTIONS
    // ==========================================

    const setSuperadmin = () => {

        req.user = {
            id: 4,
            username: "superadmin",
            role: "superadmin"
        };
    };

    const getResponseData = () => {

        expect(res.json).toHaveBeenCalledTimes(1);

        const response = res.json.mock.calls[0][0];

        expect(response.success).toBe(true);

        return response.data;
    };

    const expectHiddenIds = (data) => {

        expect(data).not.toHaveProperty("id");

        expect(data).not.toHaveProperty("user_id");

        expect(data).not.toHaveProperty("url_id");
    };

    const expectVisibleIds = (data, ownerId = 30) => {

        expect(data).toHaveProperty("id", 100);

        expect(data).toHaveProperty("user_id", ownerId);
    };

    // ==========================================
    // NORMAL USER RESPONSE TESTING
    // ==========================================

    // TEST 6: Create URL

    test("Normal User cannot see IDs when creating URL", async () => {

        await shortenUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(201);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.short_code).toBe("ABC123");

        expect(data.original_url)
            .toBe("https://www.example.com");

        // Internal ownership must remain unchanged
        expect(Url.create).toHaveBeenCalledWith(
            expect.objectContaining({
                user_id: 30
            })
        );
    });

    // TEST 7: Get URL details

    test("Normal User cannot see IDs in URL details", async () => {

        await getUrlDetails(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.short_code).toBe("ABC123");
    });

    // TEST 8: Get all URLs

    test("Normal User cannot see IDs in URL list", async () => {

        Url.findAllAuthorized.mockResolvedValue([
            mockUrl,
            {
                ...mockUrl,
                id: 101,
                short_code: "XYZ456"
            }
        ]);

        await getUserUrls(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expect(Array.isArray(data)).toBe(true);

        expect(data).toHaveLength(2);

        data.forEach((url) => {

            expectHiddenIds(url);

            expect(url).toHaveProperty("short_code");
        });
    });

    // TEST 9: Update URL

    test("Normal User cannot see IDs after updating URL", async () => {

        await updateUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.short_code).toBe("ABC123");
    });

    // TEST 10: Toggle URL status

    test("Normal User cannot see IDs after toggling URL status", async () => {

        await toggleUrlStatus(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.short_code).toBe("ABC123");

        expect(typeof data.is_active).toBe("boolean");
    });

    // TEST 11: Delete URL

    test("Normal User cannot see IDs after deleting URL", async () => {

        await deleteUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.qr_cleanup_successful).toBe(true);
    });

    // ==========================================
    // SUPERADMIN RESPONSE TESTING
    // ==========================================

    // TEST 12: Create URL

    test("Superadmin can see IDs when creating URL", async () => {

        setSuperadmin();

        await shortenUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(201);

        const data = getResponseData();

        expectVisibleIds(data, 4);

        expect(data.short_code).toBe("ABC123");
    });

    // TEST 13: Get URL details

    test("Superadmin can see IDs in URL details", async () => {

        setSuperadmin();

        await getUrlDetails(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectVisibleIds(data);

        expect(data.short_code).toBe("ABC123");
    });

    // TEST 14: Get all URLs

    test("Superadmin can see IDs in URL list", async () => {

        setSuperadmin();

        Url.findAllAuthorized.mockResolvedValue([
            mockUrl,
            {
                ...mockUrl,
                id: 101,
                user_id: 4,
                short_code: "XYZ456"
            }
        ]);

        await getUserUrls(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expect(Array.isArray(data)).toBe(true);

        expect(data).toHaveLength(2);

        expectVisibleIds(data[0]);

        expect(data[1]).toHaveProperty("id", 101);

        expect(data[1]).toHaveProperty("user_id", 4);
    });

    // TEST 15: Update URL

    test("Superadmin can see IDs after updating URL", async () => {

        setSuperadmin();

        await updateUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectVisibleIds(data);

        expect(data.short_code).toBe("ABC123");
    });

    // TEST 16: Toggle URL status

    test("Superadmin can see IDs after toggling URL status", async () => {

        setSuperadmin();

        await toggleUrlStatus(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectVisibleIds(data);

        expect(data.short_code).toBe("ABC123");

        expect(typeof data.is_active).toBe("boolean");
    });

    // TEST 17: Delete URL

    test("Superadmin receives successful deletion response without IDs", async () => {

        setSuperadmin();

        await deleteUrl(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        const data = getResponseData();

        expectHiddenIds(data);

        expect(data.qr_cleanup_successful).toBe(true);
    });

});