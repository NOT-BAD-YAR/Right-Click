// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC721/utils/ERC721Holder.sol";
import "@openzeppelin/contracts/interfaces/IERC2981.sol";
import "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Marketplace
 * @notice Decentralized NFT marketplace supporting fixed-price listings, timed auctions,
 *         secondary resales, platform fees, and ERC-2981 creator royalties.
 */
contract Marketplace is ReentrancyGuard, Ownable, ERC721Holder {
    uint96 public constant MAX_PLATFORM_FEE_BPS = 1000; // 10% max platform fee
    uint256 public constant MIN_AUCTION_DURATION = 60; // 1 minute minimum

    uint96 public platformFeeBps;
    uint256 public accumulatedFees;

    uint256 private _nextListingId = 1;
    uint256 private _nextAuctionId = 1;

    struct Listing {
        address nftContract;
        uint256 tokenId;
        address seller;
        uint256 price;
        bool active;
    }

    struct Auction {
        address nftContract;
        uint256 tokenId;
        address seller;
        uint256 minPrice;
        address highestBidder;
        uint256 highestBid;
        uint256 endTime;
        bool settled;
    }

    mapping(uint256 => Listing) public listings;
    mapping(uint256 => Auction) public auctions;
    mapping(address => uint256) public pendingReturns;

    event ItemListed(
        uint256 indexed listingId,
        address indexed nftContract,
        uint256 indexed tokenId,
        address seller,
        uint256 price
    );
    event ItemSold(
        uint256 indexed listingId,
        address indexed nftContract,
        uint256 indexed tokenId,
        address seller,
        address buyer,
        uint256 price
    );
    event ListingCanceled(uint256 indexed listingId);

    event AuctionCreated(
        uint256 indexed auctionId,
        address indexed nftContract,
        uint256 indexed tokenId,
        address seller,
        uint256 minPrice,
        uint256 endTime
    );
    event BidPlaced(
        uint256 indexed auctionId,
        address indexed bidder,
        uint256 amount
    );
    event BidRefundWithdrawn(address indexed bidder, uint256 amount);
    event AuctionEnded(
        uint256 indexed auctionId,
        address indexed winner,
        uint256 finalPrice
    );

    event PlatformFeeUpdated(uint96 newFeeBps);
    event FeesWithdrawn(address indexed recipient, uint256 amount);

    constructor(uint96 initialPlatformFeeBps) Ownable(msg.sender) {
        require(
            initialPlatformFeeBps <= MAX_PLATFORM_FEE_BPS,
            "Platform fee exceeds cap"
        );
        platformFeeBps = initialPlatformFeeBps;
    }

    // =========================================================================
    // Fixed-Price Listings & Resales
    // =========================================================================

    /**
     * @notice List an NFT for fixed-price sale. Caller must approve this contract first.
     */
    function listItem(
        address nftContract,
        uint256 tokenId,
        uint256 price
    ) external nonReentrant returns (uint256) {
        require(nftContract != address(0), "Invalid NFT contract");
        require(price > 0, "Price must be greater than zero");

        IERC721(nftContract).safeTransferFrom(
            msg.sender,
            address(this),
            tokenId
        );

        uint256 listingId = _nextListingId++;
        listings[listingId] = Listing({
            nftContract: nftContract,
            tokenId: tokenId,
            seller: msg.sender,
            price: price,
            active: true
        });

        emit ItemListed(listingId, nftContract, tokenId, msg.sender, price);
        return listingId;
    }

    /**
     * @notice Purchase an active fixed-price listing by sending the exact ETH price.
     */
    function buyItem(uint256 listingId) external payable nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing is not active");
        require(msg.sender != listing.seller, "Seller cannot buy own item");
        require(msg.value == listing.price, "Incorrect payment amount");

        listing.active = false;

        _settleSale(
            listing.nftContract,
            listing.tokenId,
            listing.seller,
            msg.sender,
            listing.price
        );

        emit ItemSold(
            listingId,
            listing.nftContract,
            listing.tokenId,
            listing.seller,
            msg.sender,
            listing.price
        );
    }

    /**
     * @notice Cancel an active fixed-price listing and return the NFT to the seller.
     */
    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing is not active");
        require(msg.sender == listing.seller, "Only seller can cancel");

        listing.active = false;

        IERC721(listing.nftContract).safeTransferFrom(
            address(this),
            listing.seller,
            listing.tokenId
        );

        emit ListingCanceled(listingId);
    }

    // =========================================================================
    // Timed Auctions
    // =========================================================================

    /**
     * @notice Start a timed auction for an NFT. Caller must approve this contract first.
     */
    function createAuction(
        address nftContract,
        uint256 tokenId,
        uint256 minPrice,
        uint256 durationSeconds
    ) external nonReentrant returns (uint256) {
        require(nftContract != address(0), "Invalid NFT contract");
        require(minPrice > 0, "Minimum price must be greater than zero");
        require(
            durationSeconds >= MIN_AUCTION_DURATION,
            "Duration below minimum"
        );

        IERC721(nftContract).safeTransferFrom(
            msg.sender,
            address(this),
            tokenId
        );

        uint256 auctionId = _nextAuctionId++;
        uint256 endTime = block.timestamp + durationSeconds;

        auctions[auctionId] = Auction({
            nftContract: nftContract,
            tokenId: tokenId,
            seller: msg.sender,
            minPrice: minPrice,
            highestBidder: address(0),
            highestBid: 0,
            endTime: endTime,
            settled: false
        });

        emit AuctionCreated(
            auctionId,
            nftContract,
            tokenId,
            msg.sender,
            minPrice,
            endTime
        );
        return auctionId;
    }

    /**
     * @notice Place a bid on an active auction. Outbid amounts are held for safe withdrawal.
     */
    function placeBid(uint256 auctionId) external payable nonReentrant {
        Auction storage auction = auctions[auctionId];
        require(auction.endTime > 0, "Auction does not exist");
        require(!auction.settled, "Auction already settled");
        require(block.timestamp < auction.endTime, "Auction has ended");
        require(msg.sender != auction.seller, "Seller cannot bid");
        require(msg.value >= auction.minPrice, "Bid below minimum price");
        require(msg.value > auction.highestBid, "Bid not higher than current");

        if (auction.highestBidder != address(0)) {
            pendingReturns[auction.highestBidder] += auction.highestBid;
        }

        auction.highestBidder = msg.sender;
        auction.highestBid = msg.value;

        emit BidPlaced(auctionId, msg.sender, msg.value);
    }

    /**
     * @notice Withdraw ETH refunded from being outbid in an auction.
     */
    function withdrawBidRefund() external nonReentrant {
        uint256 amount = pendingReturns[msg.sender];
        require(amount > 0, "No refund available");

        pendingReturns[msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Refund transfer failed");

        emit BidRefundWithdrawn(msg.sender, amount);
    }

    /**
     * @notice Settle an ended auction. Transfers NFT to winner or returns to seller if no bids.
     */
    function endAuction(uint256 auctionId) external nonReentrant {
        Auction storage auction = auctions[auctionId];
        require(auction.endTime > 0, "Auction does not exist");
        require(!auction.settled, "Auction already settled");
        require(block.timestamp >= auction.endTime, "Auction still active");

        auction.settled = true;

        if (auction.highestBidder != address(0)) {
            _settleSale(
                auction.nftContract,
                auction.tokenId,
                auction.seller,
                auction.highestBidder,
                auction.highestBid
            );
            emit AuctionEnded(
                auctionId,
                auction.highestBidder,
                auction.highestBid
            );
        } else {
            IERC721(auction.nftContract).safeTransferFrom(
                address(this),
                auction.seller,
                auction.tokenId
            );
            emit AuctionEnded(auctionId, address(0), 0);
        }
    }

    // =========================================================================
    // Admin & Internal Settlement
    // =========================================================================

    function setPlatformFeeBps(uint96 newFeeBps) external onlyOwner {
        require(newFeeBps <= MAX_PLATFORM_FEE_BPS, "Platform fee exceeds cap");
        platformFeeBps = newFeeBps;
        emit PlatformFeeUpdated(newFeeBps);
    }

    function withdrawPlatformFees(
        address payable recipient
    ) external onlyOwner nonReentrant {
        require(recipient != address(0), "Invalid recipient");
        uint256 amount = accumulatedFees;
        require(amount > 0, "No fees to withdraw");

        accumulatedFees = 0;

        (bool success, ) = recipient.call{value: amount}("");
        require(success, "Fee withdrawal failed");

        emit FeesWithdrawn(recipient, amount);
    }

    function _settleSale(
        address nftContract,
        uint256 tokenId,
        address seller,
        address buyer,
        uint256 salePrice
    ) internal {
        uint256 platformFee = (salePrice * platformFeeBps) / 10000;
        uint256 royaltyAmount = 0;
        address royaltyReceiver = address(0);

        if (
            IERC165(nftContract).supportsInterface(type(IERC2981).interfaceId)
        ) {
            (royaltyReceiver, royaltyAmount) = IERC2981(nftContract)
                .royaltyInfo(tokenId, salePrice);

            // Skip royalty if seller is the royalty receiver (e.g., primary sale)
            if (royaltyReceiver == seller || royaltyReceiver == address(0)) {
                royaltyAmount = 0;
                royaltyReceiver = address(0);
            }
        }

        require(
            platformFee + royaltyAmount <= salePrice,
            "Fees exceed sale price"
        );

        uint256 sellerPayout = salePrice - platformFee - royaltyAmount;
        accumulatedFees += platformFee;

        IERC721(nftContract).safeTransferFrom(address(this), buyer, tokenId);

        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            (bool royaltySuccess, ) = payable(royaltyReceiver).call{
                value: royaltyAmount
            }("");
            require(royaltySuccess, "Royalty transfer failed");
        }

        (bool sellerSuccess, ) = payable(seller).call{value: sellerPayout}("");
        require(sellerSuccess, "Seller payout failed");
    }
}
