const Listing = require("../models/listing");
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');



module.exports.index = async (req, res) => {
	const search = typeof req.query.q === "string" ? req.query.q.trim() : "";
	const filter = {};
	if (search) {
		const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const match = new RegExp(escaped, "i");
		filter.$or = [{ title: match }, { location: match }, { country: match }];
	}
	const allListings = await Listing.find(filter);
	res.render("listings/index", { allListings, search });
};

module.exports.renderNewForm = (req, res) => {
	res.render("listings/new");
};

module.exports.showListing = async (req, res) => {
	const { id } = req.params;
	const listing = await Listing.findById(id)
		.populate({
			path: "reviews",
			populate: {
				path: "author",
			},
		})
		.populate("owner");

	if (!listing) {
		req.flash("error", "Listing not found!");
		return res.redirect("/listings");
	}

	res.render("listings/show", { listing });
};

module.exports.createListing = async (req, res, next) => {
    try {
        // Geocoding
        const geocodingClient = mbxGeocoding({ accessToken: process.env.MAP_TOKEN });
        const response = await geocodingClient.forwardGeocode({
            query: req.body.listing.location,
            limit: 1,
        }).send();

        if (!response.body.features?.length) {
            req.flash("error", "Could not geocode the location");
            return res.redirect("/listings/new");
        }

        // Create new listing
        const newListing = new Listing(req.body.listing);
        newListing.owner = req.user._id;
        
        // Fix the typo here (geometry instead of geomety)
        newListing.geometry = response.body.features[0].geometry;

        // Handle image upload if present
        if (req.file) {
            newListing.image = {
                url: req.file.path,
                filename: req.file.filename
            };
        }

        await newListing.save();
        
        req.flash("success", "New listing created!");
        res.redirect(`/listings/${newListing._id}`);
    } catch (err) {
        // Handle errors properly
         console.error("Listing creation error:", err);
  		return next(err); // ✅ pass error to Express error handler
    }
};

module.exports.renderEditForm = async (req, res) => {
	const { id } = req.params;
	const listing = await Listing.findById(id);
	if (!listing) {
		req.flash("error", "Listing you requested does not exist!");
		return res.redirect("/listings");
	}
	res.render("listings/edit", { listing });
};

module.exports.updateListing = async (req, res) => {
	const { id } = req.params;
	const listing = await Listing.findByIdAndUpdate(id, {
		...req.body.listing,
	});

	if (!listing) {
		req.flash("error", "Listing not found!");
		return res.redirect("/listings");  
	}

	if (req.file) {
		let url = req.file.path;
		let filename = req.file.filename;
		listing.image = { url, filename };
		await listing.save(); // Save only if image is modified
	}

	req.flash("success", "Successfully updated listing!");
	res.redirect(`/listings/${listing._id}`);
};

module.exports.destroyListing = async (req, res) => {
	const { id } = req.params;
	const listing = await Listing.findById(id);

		if (!listing) {
		req.flash("error", "Cannot delete: Listing not found!");
		return res.redirect("/listings");  
	}

	await Listing.findByIdAndDelete(id);
	req.flash("success", "Successfully deleted listing!");
	res.redirect("/listings");
};
