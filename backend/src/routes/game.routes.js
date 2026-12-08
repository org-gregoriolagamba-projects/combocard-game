/**
 * Game Routes
 * 
 * Routes for game management.
 */

import { Router } from "express";
import * as gameController from "../controllers/game.controller.js";
import { validate } from "../middleware/validation.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { joinCodeLimiters } from "../middleware/rateLimiter.middleware.js";
import {
  createGameSchema,
  joinByCodeSchema,
  claimCollectionSchema,
  useJollySchema,
  startJollySchema,
} from "../validation/schemas.js";

const router = Router();

// Every game route needs a logged-in player, who is taken from the access token
router.use(requireAuth);

/**
 * @route   GET /api/games/lobby
 * @desc    Get list of public waiting games
 * @access  Authenticated
 */
router.get("/lobby", gameController.getLobby);

/**
 * @route   GET /api/games/rematch-invites
 * @desc    The invitations to a rematch (Rigioca) that the player has now
 * @access  Authenticated
 */
router.get("/rematch-invites", gameController.getRematchInvites);

/**
 * @route   POST /api/games
 * @desc    Create a new game
 * @access  Authenticated
 */
router.post("/", validate(createGameSchema), gameController.createGame);

/**
 * @route   GET /api/games/:gameId
 * @desc    Get game by ID
 * @access  Authenticated
 */
router.get("/:gameId", gameController.getGame);

/**
 * @route   POST /api/games/join-by-code
 * @desc    Join a game with its short code (AB-123-CD) or with its id
 * @access  Authenticated, with a limit on the wrong codes
 */
router.post("/join-by-code", ...joinCodeLimiters, validate(joinByCodeSchema), gameController.joinGameByCode);

/**
 * @route   POST /api/games/:gameId/join
 * @desc    Join a game
 * @access  Authenticated
 */
router.post("/:gameId/join", gameController.joinGame);

/**
 * @route   POST /api/games/:gameId/rematch
 * @desc    Rigioca: a new game, by invitation, with the same players and rules, from a finished game
 * @access  Authenticated, one who stayed until the end
 */
router.post("/:gameId/rematch", gameController.rematchGame);

/**
 * @route   POST /api/games/:gameId/rematch/decline
 * @desc    An invited player gives up the rematch: a seat less, and the game goes on without them
 * @access  Private
 */
router.post("/:gameId/rematch/decline", gameController.declineRematch);

/**
 * @route   POST /api/games/:gameId/start
 * @desc    Start a game
 * @access  Authenticated
 */
router.post("/:gameId/start", gameController.startGame);

/**
 * @route   POST /api/games/:gameId/draw
 * @desc    Draw a card
 * @access  Authenticated
 */
router.post("/:gameId/draw", gameController.drawCard);

/**
 * @route   POST /api/games/:gameId/pause
 * @desc    The creator pauses the game
 * @access  Authenticated (the creator)
 */
router.post("/:gameId/pause", gameController.pausaPartita);

/**
 * @route   POST /api/games/:gameId/resume
 * @desc    The creator takes the game up again
 * @access  Authenticated (the creator)
 */
router.post("/:gameId/resume", gameController.riprendiPartita);

/**
 * @route   POST /api/games/:gameId/claim
 * @desc    Claim a collection
 * @access  Authenticated
 */
router.post("/:gameId/claim", validate(claimCollectionSchema), gameController.claimCollection);

/**
 * @route   POST /api/games/:gameId/jolly
 * @desc    Use jolly card
 * @access  Authenticated
 */
router.post("/:gameId/jolly", validate(useJollySchema), gameController.useJolly);

/**
 * @route   POST /api/games/:gameId/jolly/start
 * @desc    Declare the jolly for a collection: draws are paused while the player chooses the card
 * @access  Authenticated
 */
router.post("/:gameId/jolly/start", validate(startJollySchema), gameController.startJollyChoice);

/**
 * @route   POST /api/games/:gameId/jolly/cancel
 * @desc    Give the jolly choice up: draws can go on
 * @access  Authenticated
 */
router.post("/:gameId/jolly/cancel", gameController.cancelJollyChoice);

/**
 * @route   POST /api/games/:gameId/leave
 * @desc    Leave a game
 * @access  Authenticated
 */
router.post("/:gameId/leave", gameController.leaveGame);

export default router;
