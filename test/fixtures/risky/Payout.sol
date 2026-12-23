// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Payout {
    mapping(address => uint256) public credits;
    uint256 public gasStart;

    // exchange-style withdrawal with a fixed gas limit
    function withdraw(address payable to, uint256 amount) external {
        to.transfer(amount); // GG002
    }

    function refund(address payable to) external {
        bool ok = to.send(1);
        require(ok);
    }

    function relay(address target, bytes calldata data) external {
        (bool ok, ) = target.call{gas: 50000}(data); // GG005
        require(ok);
    }

    function meter(address target, bytes calldata data) external {
        uint256 g0 = gasleft();
        (bool ok, ) = target.call(data);
        uint256 used = g0 - gasleft(); // GG004
        require(ok);
        credits[msg.sender] += used;
    }

    function deploy(bytes memory init) external returns (address a) {
        assembly {
            a := create(0, add(init, 0x20), mload(init))
            pop(create2(0, add(init, 0x20), mload(init), 1)) // GG006
        }
    }

    function deployChecked(bytes memory init) external returns (address a) {
        assembly {
            a := create(0, add(init, 0x20), mload(init))
            if iszero(a) { revert(0, 0) }
        }
    }
}
