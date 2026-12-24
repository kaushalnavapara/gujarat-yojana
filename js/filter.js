const NEED_MAP = {
    farmer: ["farmer"],
    education: ["student"],
    business: ["business"],
    employment: ["business", "worker", "unemployed"],
    women: ["female"],
    family: ["all"]
};

function matchScheme(scheme, user) {
    if (user.age !== null &&
        (user.age < scheme.min_age || user.age > scheme.max_age)) {
        return false;
    }

    if (user.income !== null && scheme.max_income !== null &&
        user.income > scheme.max_income) {
        return false;
    }

    if (user.gender && !scheme.genders.includes("all") &&
        !scheme.genders.includes(user.gender)) {
        return false;
    }

    if (user.category && !scheme.categories.includes("all") &&
        !scheme.categories.includes(user.category)) {
        return false;
    }

    if (user.occupation && !scheme.occupations.includes("all") &&
        !scheme.occupations.includes(user.occupation)) {
        return false;
    }

    return true;
}

function filterSchemes(schemes, user) {
    return schemes.filter(scheme => matchScheme(scheme, user));
}

function filterByNeed(schemes, need) {
    const allowed = NEED_MAP[need] || [];

    return schemes.filter(scheme => {
        if (need === "women") {
            return scheme.genders.includes("female") ||
                (scheme.genders.includes("all") && scheme.id === 2);
        }

        if (need === "family") {
            return scheme.id === 2;
        }

        return scheme.occupations.some(item =>
            allowed.includes(item) || item === "all"
        );
    });
}
