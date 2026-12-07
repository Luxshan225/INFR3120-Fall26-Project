# Campus Gear Board

**INFR3120 Fall 2026 Group Project · Final Release**

Campus Gear Board is a web application where students can post equipment they’re willing to lend, such as calculators, tripods, and HDMI adapters. Anyone can browse the board to see what’s available and find the suggested campus pickup location. Students can create an account to publish and manage their own listings.

## Project links

- [Live website — Angular frontend] https://campus-gear-boar-final.onrender.com
- [Express backend — API health check] https://campus-gear-board-api.onrender.com
- [GitHub repository] https://github.com/Luxshan225/INFR3120-Fall26-Project.git
- [Project plan](./project-plan.docx)

## Final release features

- Browse gear listings with item names, categories, descriptions, and campus pickup locations.
- Register with an email and password, then log in to create a listing.
- Edit or delete listings you created. The Express API checks that you’re signed in and own the listing before allowing either action.
- Use **Login** in the navigation when signed out and **Logout** when signed in. The **Register** link is on the Login page.
- Browse existing Part 1 listings. Those listings were created before accounts were introduced, so they have no owner and cannot be edited or deleted through the final release.

## Technology and hosting

| Component | Technology |
| --- | --- |
| Frontend | Angular and CSS, deployed as a Render Web Service |
| Backend | Node.js and Express, deployed as a separate Render Web Service |
| Database | MongoDB Atlas and Mongoose |
| Authentication | Password hashing with bcryptjs and MongoDB-backed sessions with Express Session |




