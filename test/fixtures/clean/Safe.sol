// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 { function transfer(address to, uint256 amount) external returns (bool); }

contract Safe {
    IERC20 public token;
    uint256 public constant SUPPLY = 21000; // not a gas value
    uint256 public timeout = 21000; // seconds, not gas

    function pay(address to, uint256 amount) external {
        token.transfer(to, amount);
        (bool ok, ) = payable(to).call{value: amount}("");
        require(ok);
    }

    // a comment mentioning gas 21000 and transfer( should not count: gasLimit 21000
    /* block comment: to.transfer(x) gas 21000 */
    function deployChecked(bytes memory init) external returns (address a) {
        assembly {
            a := create(0, add(init, 0x20), mload(init))
            if iszero(a) { revert(0, 0) }
        }
    }
}
