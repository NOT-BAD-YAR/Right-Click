// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MarketplaceNFT
 * @notice ERC-721 NFT contract supporting per-token metadata URIs, creator provenance,
 *         and ERC-2981 on-chain royalty configuration.
 */
contract MarketplaceNFT is ERC721URIStorage, ERC2981, Ownable {
    uint96 public constant MAX_ROYALTY_BPS = 1000; // 10% maximum royalty

    uint256 private _nextTokenId = 1;
    mapping(uint256 => address) private _creators;

    event NFTMinted(
        uint256 indexed tokenId,
        address indexed creator,
        string tokenURI,
        uint96 royaltyBps
    );

    constructor() ERC721("BTW Marketplace NFT", "BTWNFT") Ownable(msg.sender) {}

    /**
     * @notice Mint a new unique NFT to the caller.
     * @param uri Metadata URI (e.g., IPFS link) describing the asset.
     * @param royaltyBps Creator royalty in basis points (e.g., 500 = 5%).
     * @return tokenId The newly minted token ID.
     */
    function mintNFT(
        string calldata uri,
        uint96 royaltyBps
    ) external returns (uint256) {
        require(bytes(uri).length > 0, "Token URI cannot be empty");
        require(royaltyBps <= MAX_ROYALTY_BPS, "Royalty exceeds 10% cap");

        uint256 tokenId = _nextTokenId;
        _nextTokenId++;

        _safeMint(msg.sender, tokenId);
        _setTokenURI(tokenId, uri);

        if (royaltyBps > 0) {
            _setTokenRoyalty(tokenId, msg.sender, royaltyBps);
        }

        _creators[tokenId] = msg.sender;

        emit NFTMinted(tokenId, msg.sender, uri, royaltyBps);
        return tokenId;
    }

    /**
     * @notice Returns the original creator address of a minted token.
     */
    function creatorOf(uint256 tokenId) external view returns (address) {
        require(_ownerOf(tokenId) != address(0), "Token does not exist");
        return _creators[tokenId];
    }

    /**
     * @notice Returns the total number of NFTs minted so far.
     */
    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    /**
     * @dev Required override for ERC721URIStorage + ERC2981 multiple inheritance.
     */
    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC721URIStorage, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
